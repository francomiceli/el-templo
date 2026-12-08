import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() }),
}))

vi.mock('src/boot/axios', () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}))

import { api } from 'src/boot/axios'
import { useAgoraStore } from '../useAgoraStore'
import { olimpoClosedKey, olimpoComboKey } from 'src/utils/olimpo-view'
import type {
  OlimpoBoardData,
  OlimpoPeriod,
  OlimpoPeriodKey,
  OlimpoResponse,
  OlimpoRow,
  OlimpoTable,
  PastEncuentro,
  UpcomingEncuentroItem,
} from 'src/types/agora'
import type { MemberEncuentro } from 'src/types/encuentros'

const get = vi.mocked(api.get)
const post = vi.mocked(api.post)

// ── Fixtures ────────────────────────────────────────────────────────────────

function encuentro(id: number, over: Partial<MemberEncuentro> = {}): MemberEncuentro {
  return {
    id,
    groupId: id,
    groupSize: 1,
    title: `Encuentro ${id}`,
    description: '',
    whatToBring: null,
    linkUrl: null,
    linkLabel: null,
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: null,
    showGoingCount: true,
    cover: { kind: 'dibujo', key: null, url: null },
    date: '2026-12-19',
    startTime: '21:00',
    arrivalTime: null,
    timezone: 'America/Argentina/Buenos_Aires',
    place: { branchId: null, name: 'Salón', address: null, previousName: null },
    mode: 'asisto',
    scheduleId: null,
    auraAmount: 1,
    whoCanJoin: 'todos',
    capacity: null,
    goingCount: 5,
    waitlistCount: 0,
    status: 'activo',
    started: false,
    change: null,
    viewer: {
      state: 'none',
      waitlistPosition: null,
      eligible: true,
      auraEarned: 0,
      visible: true,
      canSeeList: true,
      listReason: 'ok',
    },
    faces: [],
    listAvailable: true,
    otherDates: [],
    ...over,
  }
}

function item(
  id: number,
  isNew = false,
  over: Partial<MemberEncuentro> = {},
): UpcomingEncuentroItem {
  return { encuentro: encuentro(id, over), isNew }
}

function pastItem(id: number): PastEncuentro {
  return {
    id,
    title: `Pasado ${id}`,
    date: '2026-11-28',
    cover: { kind: 'dibujo', key: null, url: null },
    count: 4,
    countKind: 'anotados',
  }
}

const TABLES: OlimpoTable[] = [
  {
    key: 'semana',
    name: 'Aura de la semana',
    blurb: 'Clases',
    rule: 'Suma',
    period: 'week',
  },
  {
    key: 'recibida',
    name: 'Aura recibida',
    blurb: 'Regalos',
    rule: 'Suma lo recibido',
    period: 'week',
  },
  { key: 'mes', name: 'Aura del mes', blurb: 'Clases', rule: 'Suma del mes', period: 'month' },
]

const WEEKS: OlimpoPeriod[] = [
  { key: 'esta', start: '2026-11-30', end: '2026-12-06' },
  { key: 'pasada', start: '2026-11-23', end: '2026-11-29' },
]
const MONTHS: OlimpoPeriod[] = [
  { key: 'esta', start: '2026-12-01', end: '2026-12-31' },
  { key: 'pasada', start: '2026-11-01', end: '2026-11-30' },
]

function olimpoRow(firstName: string, over: Partial<OlimpoRow> = {}): OlimpoRow {
  return {
    rank: 1,
    shared: false,
    repeat: false,
    firstName,
    lastInitial: 'X',
    photoUrl: null,
    aura: 10,
    isMe: false,
    ...over,
  }
}

function olimpoRes(opts: {
  table?: string
  scope?: string
  period?: OlimpoPeriodKey
  names?: string[]
}): OlimpoResponse {
  const table = opts.table ?? 'semana'
  const board: OlimpoBoardData = {
    rows: (opts.names ?? ['Ana']).map((n) => olimpoRow(n)),
    cut: null,
    me: { kind: 'puesto', rank: 1, aura: 10, tiedWith: 0, above: null, branchName: null },
  }
  return {
    access: { canSee: true, reason: 'ok' },
    tables: TABLES,
    scopes: [
      { key: '12', name: 'Alberti', mine: true },
      { key: 'todas', name: 'Todas las sedes', mine: false },
    ],
    periods: table === 'mes' ? MONTHS : WEEKS,
    selected: { table, scope: opts.scope ?? '12', period: opts.period ?? 'esta' },
    board,
  }
}

function axiosError(status: number): AxiosError {
  const config = {} as InternalAxiosRequestConfig
  const response = { status, data: {}, statusText: '', headers: {}, config } as AxiosResponse
  return new AxiosError('fallo', 'ERR_BAD_REQUEST', config, undefined, response)
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined
  let reject: (reason: unknown) => void = () => undefined
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Parámetros del n-ésimo pedido al Olimpo. */
function olimpoParams(n: number): unknown {
  const call = get.mock.calls.filter((c) => c[0] === '/members/aura/olimpo')[n]
  return (call?.[1] as { params?: unknown } | undefined)?.params
}

function olimpoCalls(): number {
  return get.mock.calls.filter((c) => c[0] === '/members/aura/olimpo').length
}

beforeEach(() => {
  setActivePinia(createPinia())
  get.mockReset()
  post.mockReset()
  warn.mockClear()
})

// ── Encuentros ──────────────────────────────────────────────────────────────

describe('useAgoraStore: próximos', () => {
  it('loadUpcoming pide la lista, la deja en el orden recibido y toma el conteo del servidor', async () => {
    const d = deferred<{ data: unknown }>()
    get.mockReturnValue(d.promise)
    const store = useAgoraStore()
    expect(store.upcomingStatus).toBe('idle')
    const pending = store.loadUpcoming()
    expect(store.upcomingStatus).toBe('loading')
    d.resolve({ data: { items: [item(3, true), item(1), item(2, true)], unseenCount: 2 } })
    expect(await pending).toBe('ok')
    expect(get).toHaveBeenCalledWith('/members/encuentros/upcoming')
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([3, 1, 2])
    expect(store.upcoming.map((i) => i.isNew)).toEqual([true, false, true])
    expect(store.unseenCount).toBe(2)
    expect(store.upcomingStatus).toBe('ok')
  })

  it('si falla sin datos previos: error, estado error y lista vacía', async () => {
    get.mockRejectedValue(new Error('red'))
    const store = useAgoraStore()
    expect(await store.loadUpcoming()).toBe('error')
    expect(store.upcomingStatus).toBe('error')
    expect(store.upcoming).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('si falla con datos previos: los conserva, devuelve error y la fila sigue en ok', async () => {
    get.mockResolvedValueOnce({ data: { items: [item(1), item(2)], unseenCount: 1 } })
    const store = useAgoraStore()
    await store.loadUpcoming()
    get.mockRejectedValueOnce(new Error('red'))
    expect(await store.loadUpcoming()).toBe('error')
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([1, 2])
    expect(store.unseenCount).toBe(1)
    expect(store.upcomingStatus).toBe('ok')
  })

  it('un reintento después de un error vuelve a pedir y se recupera', async () => {
    get.mockRejectedValueOnce(new Error('red'))
    const store = useAgoraStore()
    await store.loadUpcoming()
    get.mockResolvedValueOnce({ data: { items: [item(7)], unseenCount: 0 } })
    expect(await store.loadUpcoming()).toBe('ok')
    expect(get).toHaveBeenCalledTimes(2)
    expect(store.upcomingStatus).toBe('ok')
    expect(store.upcoming).toHaveLength(1)
  })

  it('dos loadUpcoming seguidos con el primero en vuelo hacen UN solo pedido', async () => {
    const d = deferred<{ data: unknown }>()
    get.mockReturnValue(d.promise)
    const store = useAgoraStore()
    const a = store.loadUpcoming()
    const b = store.loadUpcoming()
    expect(get).toHaveBeenCalledTimes(1)
    d.resolve({ data: { items: [item(1)], unseenCount: 0 } })
    expect(await a).toBe('ok')
    expect(await b).toBe('ok')
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('reset() con un pedido en vuelo: la respuesta no puebla nada y la carga devuelve stale', async () => {
    const d = deferred<{ data: unknown }>()
    get.mockReturnValue(d.promise)
    const store = useAgoraStore()
    const pending = store.loadUpcoming()
    store.reset()
    d.resolve({ data: { items: [item(1)], unseenCount: 4 } })
    expect(await pending).toBe('stale')
    expect(store.upcoming).toEqual([])
    expect(store.unseenCount).toBe(0)
    expect(store.upcomingStatus).toBe('idle')
  })

  it('tras un reset se vuelve a pedir (el pedido descartado no queda compartido)', async () => {
    const d = deferred<{ data: unknown }>()
    get.mockReturnValueOnce(d.promise)
    const store = useAgoraStore()
    void store.loadUpcoming()
    store.reset()
    get.mockResolvedValueOnce({ data: { items: [item(9)], unseenCount: 0 } })
    expect(await store.loadUpcoming()).toBe('ok')
    expect(get).toHaveBeenCalledTimes(2)
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([9])
  })
})

describe('useAgoraStore: pasados', () => {
  it('loadPast llena la lista', async () => {
    get.mockResolvedValue({ data: { items: [pastItem(5), pastItem(4)] } })
    const store = useAgoraStore()
    expect(await store.loadPast()).toBe('ok')
    expect(get).toHaveBeenCalledWith('/members/encuentros/past')
    expect(store.past.map((p) => p.id)).toEqual([5, 4])
  })

  it('si falla deja la lista vacía y no lanza', async () => {
    get.mockResolvedValueOnce({ data: { items: [pastItem(5)] } })
    const store = useAgoraStore()
    await store.loadPast()
    get.mockRejectedValueOnce(new Error('red'))
    expect(await store.loadPast()).toBe('error')
    expect(store.past).toEqual([])
  })
})

describe('useAgoraStore: refreshEncuentro (DP-24)', () => {
  async function withList(): Promise<ReturnType<typeof useAgoraStore>> {
    get.mockResolvedValueOnce({
      data: { items: [item(1, false), item(2, true), item(3, false)], unseenCount: 1 },
    })
    const store = useAgoraStore()
    await store.loadUpcoming()
    get.mockReset()
    return store
  }

  it('pide ESA tarjeta y la reemplaza en su misma posición, conservando su isNew', async () => {
    const store = await withList()
    get.mockResolvedValue({ data: encuentro(2, { goingCount: 99 }) })
    expect(await store.refreshEncuentro(2)).toBe('ok')
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/members/encuentros/2')
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([1, 2, 3])
    expect(store.upcoming[1]?.encuentro.goingCount).toBe(99)
    expect(store.upcoming[1]?.isNew).toBe(true)
    expect(store.upcoming[0]?.isNew).toBe(false)
  })

  it('con un 404 saca el elemento de la lista', async () => {
    const store = await withList()
    get.mockRejectedValue(axiosError(404))
    expect(await store.refreshEncuentro(2)).toBe('ok')
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([1, 3])
  })

  it('con otro error deja la lista como estaba', async () => {
    const store = await withList()
    get.mockRejectedValue(axiosError(500))
    expect(await store.refreshEncuentro(2)).toBe('error')
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([1, 2, 3])
    expect(store.upcoming[1]?.encuentro.goingCount).toBe(5)
  })

  it('con un id que no está en la lista no cambia nada ni pide nada', async () => {
    const store = await withList()
    expect(await store.refreshEncuentro(77)).toBe('ok')
    expect(get).not.toHaveBeenCalled()
    expect(store.upcoming.map((i) => i.encuentro.id)).toEqual([1, 2, 3])
  })

  it('una respuesta que llega después de un reset se descarta', async () => {
    const store = await withList()
    const d = deferred<{ data: MemberEncuentro }>()
    get.mockReturnValue(d.promise)
    const pending = store.refreshEncuentro(2)
    store.reset()
    d.resolve({ data: encuentro(2, { goingCount: 99 }) })
    expect(await pending).toBe('stale')
    expect(store.upcoming).toEqual([])
  })
})

describe('useAgoraStore: el punto del botón', () => {
  it('refreshUnseenCount pide el conteo y lo guarda', async () => {
    get.mockResolvedValue({ data: { count: 3 } })
    const store = useAgoraStore()
    expect(await store.refreshUnseenCount()).toBe('ok')
    expect(get).toHaveBeenCalledWith('/members/encuentros/unseen-count')
    expect(store.unseenCount).toBe(3)
  })

  it('si falla conserva el número anterior y no lanza', async () => {
    get.mockResolvedValueOnce({ data: { count: 3 } })
    const store = useAgoraStore()
    await store.refreshUnseenCount()
    get.mockRejectedValueOnce(new Error('red'))
    expect(await store.refreshUnseenCount()).toBe('error')
    expect(store.unseenCount).toBe(3)
  })

  it('markSeen hace POST /seen, deja el conteo en 0 y NO toca los isNew', async () => {
    get.mockResolvedValueOnce({ data: { items: [item(1, true), item(2, true)], unseenCount: 2 } })
    post.mockResolvedValue({ status: 204, data: '' })
    const store = useAgoraStore()
    await store.loadUpcoming()
    expect(await store.markSeen()).toBe('ok')
    expect(post).toHaveBeenCalledWith('/members/encuentros/seen')
    expect(store.unseenCount).toBe(0)
    expect(store.upcoming.map((i) => i.isNew)).toEqual([true, true])
  })

  it('si markSeen falla el conteo queda igual y no lanza', async () => {
    get.mockResolvedValueOnce({ data: { count: 2 } })
    post.mockRejectedValue(new Error('red'))
    const store = useAgoraStore()
    await store.refreshUnseenCount()
    expect(await store.markSeen()).toBe('error')
    expect(store.unseenCount).toBe(2)
  })

  it('un conteo que llega de un pedido anterior a markSeen no vuelve a prender el punto', async () => {
    const d = deferred<{ data: unknown }>()
    get.mockReturnValueOnce(d.promise)
    post.mockResolvedValue({ status: 204, data: '' })
    const store = useAgoraStore()
    const loading = store.loadUpcoming()
    await store.markSeen()
    d.resolve({ data: { items: [item(1, true)], unseenCount: 1 } })
    await loading
    expect(store.unseenCount).toBe(0)
    expect(store.upcoming).toHaveLength(1)
  })
})

// ── Olimpo ──────────────────────────────────────────────────────────────────

describe('useAgoraStore: Olimpo', () => {
  it('el primer loadOlimpo() va sin parámetros y guarda tablas, fechas, selección y lista', async () => {
    get.mockResolvedValue({ data: olimpoRes({}) })
    const store = useAgoraStore()
    expect(await store.loadOlimpo()).toBe('ok')
    expect(olimpoParams(0)).toEqual({})
    expect(store.olimpoMeta?.access).toEqual({ canSee: true, reason: 'ok' })
    expect(store.olimpoMeta?.tables.map((t) => t.period)).toEqual(['week', 'week', 'month'])
    expect(store.olimpoMeta?.scopes.map((s) => s.key)).toEqual(['12', 'todas'])
    expect(store.olimpoPeriods.semana).toEqual(WEEKS)
    expect(store.selection).toEqual({ table: 'semana', scope: '12', period: 'esta' })
    const key = olimpoComboKey({ table: 'semana', scope: '12', period: 'esta' })
    expect(store.boards[key]?.status).toBe('ok')
    expect(store.boards[key]?.data?.rows.map((r) => r.firstName)).toEqual(['Ana'])
    expect(store.olimpoStatus).toBe('ok')
  })

  it('loadOlimpo({ period: "pasada" }) pide con la tabla y la sede de la selección y la marca antes de que llegue', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValueOnce(d.promise)
    const pending = store.loadOlimpo({ period: 'pasada' })
    expect(olimpoParams(1)).toEqual({ tabla: 'semana', sede: '12', periodo: 'pasada' })
    expect(store.selection).toEqual({ table: 'semana', scope: '12', period: 'pasada' })
    expect(store.boards['semana|12|pasada']?.status).toBe('loading')
    d.resolve({ data: olimpoRes({ period: 'pasada', names: ['Beto'] }) })
    expect(await pending).toBe('ok')
    expect(store.boards['semana|12|pasada']?.status).toBe('ok')
    expect(store.boards['semana|12|pasada']?.data?.rows[0]?.firstName).toBe('Beto')
    expect(store.selection?.period).toBe('pasada')
  })

  it('sin selección previa manda exactamente lo recibido (llegada desde el aviso del lunes)', async () => {
    get.mockResolvedValue({
      data: olimpoRes({ table: 'semana', scope: 'todas', period: 'pasada' }),
    })
    const store = useAgoraStore()
    await store.loadOlimpo({ table: 'semana', period: 'pasada', scope: 'todas' })
    expect(olimpoParams(0)).toEqual({ tabla: 'semana', sede: 'todas', periodo: 'pasada' })
    expect(store.selection).toEqual({ table: 'semana', scope: 'todas', period: 'pasada' })
  })

  it('sin tabla en el argumento y sin selección previa no manda tabla', async () => {
    get.mockResolvedValue({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo({ period: 'pasada' })
    expect(olimpoParams(0)).toEqual({ periodo: 'pasada' })
    expect(olimpoParams(0)).not.toHaveProperty('tabla')
  })

  it('cambiar de tabla conserva sede y período, guarda las fechas de la nueva sin borrar las otras', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    expect(store.olimpoPeriods.mes).toBeUndefined()

    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValueOnce(d.promise)
    const pending = store.loadOlimpo({ table: 'mes' })
    expect(olimpoParams(1)).toEqual({ tabla: 'mes', sede: '12', periodo: 'esta' })
    expect(store.selection).toEqual({ table: 'mes', scope: '12', period: 'esta' })
    // Hasta que llegan, la barra no tiene las fechas del mes pero sí tiene las de la semana.
    expect(store.olimpoPeriods.mes).toBeUndefined()
    expect(store.olimpoPeriods.semana).toEqual(WEEKS)

    d.resolve({ data: olimpoRes({ table: 'mes', names: ['Caro'] }) })
    await pending
    expect(store.olimpoPeriods.mes).toEqual(MONTHS)
    expect(store.olimpoPeriods.semana).toEqual(WEEKS)
    expect(store.boards['semana|12|esta']?.data?.rows[0]?.firstName).toBe('Ana')
    expect(store.boards['mes|12|esta']?.data?.rows[0]?.firstName).toBe('Caro')
  })

  it('una combinación ya cargada vuelve sin pedido', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    get.mockResolvedValueOnce({ data: olimpoRes({ period: 'pasada' }) })
    await store.loadOlimpo({ period: 'pasada' })
    expect(olimpoCalls()).toBe(2)
    expect(await store.loadOlimpo({ period: 'esta' })).toBe('ok')
    expect(olimpoCalls()).toBe(2)
    expect(store.selection?.period).toBe('esta')
    expect(await store.loadOlimpo({ period: 'pasada' })).toBe('ok')
    expect(olimpoCalls()).toBe(2)
    expect(store.selection?.period).toBe('pasada')
  })

  it('una combinación que falló queda en error y volver a pedirla SÍ hace un pedido nuevo', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    get.mockRejectedValueOnce(new Error('red'))
    expect(await store.loadOlimpo({ scope: 'todas' })).toBe('error')
    expect(store.boards['semana|todas|esta']).toEqual({ status: 'error', data: null })
    expect(olimpoCalls()).toBe(2)
    get.mockResolvedValueOnce({ data: olimpoRes({ scope: 'todas' }) })
    expect(await store.loadOlimpo({ scope: 'todas' })).toBe('ok')
    expect(olimpoCalls()).toBe(3)
    expect(store.boards['semana|todas|esta']?.status).toBe('ok')
  })

  it('la primera carga que falla deja el estado del Olimpo en error y se puede reintentar', async () => {
    get.mockRejectedValueOnce(new Error('red'))
    const store = useAgoraStore()
    expect(await store.loadOlimpo()).toBe('error')
    expect(store.olimpoStatus).toBe('error')
    expect(store.olimpoMeta).toBeNull()
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    expect(await store.loadOlimpo()).toBe('ok')
    expect(store.olimpoStatus).toBe('ok')
  })

  it('dos pedidos iguales con el primero en vuelo hacen UN solo pedido', async () => {
    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValue(d.promise)
    const store = useAgoraStore()
    const a = store.loadOlimpo({ table: 'semana', scope: '12', period: 'esta' })
    const b = store.loadOlimpo({ table: 'semana', scope: '12', period: 'esta' })
    expect(olimpoCalls()).toBe(1)
    d.resolve({ data: olimpoRes({}) })
    expect(await a).toBe('ok')
    expect(await b).toBe('ok')
    expect(olimpoCalls()).toBe(1)
  })

  it('con access.canSee falso guarda el motivo, deja la selección en null y no guarda ninguna tabla', async () => {
    get.mockResolvedValue({
      data: {
        access: { canSee: false, reason: 'oculto' },
        tables: [],
        scopes: [],
        periods: [],
        selected: null,
        board: null,
      } satisfies OlimpoResponse,
    })
    const store = useAgoraStore()
    expect(await store.loadOlimpo()).toBe('ok')
    expect(store.olimpoMeta?.access).toEqual({ canSee: false, reason: 'oculto' })
    expect(store.olimpoMeta?.tables).toEqual([])
    expect(store.selection).toBeNull()
    expect(store.boards).toEqual({})
    expect(store.olimpoPeriods).toEqual({})
  })

  it('con canSee falso a mitad de camino saca la entrada que esperaba', async () => {
    get.mockResolvedValue({
      data: {
        access: { canSee: false, reason: 'sin_plan' },
        tables: [],
        scopes: [],
        periods: [],
        selected: null,
        board: null,
      } satisfies OlimpoResponse,
    })
    const store = useAgoraStore()
    await store.loadOlimpo({ table: 'semana', scope: '12', period: 'esta' })
    expect(store.boards).toEqual({})
    expect(store.selection).toBeNull()
  })

  it('dos respuestas desordenadas: cada una queda bajo su clave y la selección sigue siendo la última pedida', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    const a = deferred<{ data: OlimpoResponse }>()
    const b = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    const pendingA = store.loadOlimpo({ scope: 'todas' })
    const pendingB = store.loadOlimpo({ table: 'recibida' })
    expect(store.selection).toEqual({ table: 'recibida', scope: 'todas', period: 'esta' })
    b.resolve({ data: olimpoRes({ table: 'recibida', scope: 'todas', names: ['Beto'] }) })
    await pendingB
    a.resolve({ data: olimpoRes({ table: 'semana', scope: 'todas', names: ['Ana2'] }) })
    await pendingA
    expect(store.boards['recibida|todas|esta']?.data?.rows[0]?.firstName).toBe('Beto')
    expect(store.boards['semana|todas|esta']?.data?.rows[0]?.firstName).toBe('Ana2')
    expect(store.selection).toEqual({ table: 'recibida', scope: 'todas', period: 'esta' })
  })

  it('resetOlimpo vacía selección, tablas y fechas, sin tocar los encuentros', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/members/encuentros/upcoming')
        return { data: { items: [item(1, true)], unseenCount: 1 } }
      if (url === '/members/encuentros/past') return { data: { items: [pastItem(5)] } }
      return { data: olimpoRes({}) }
    })
    const store = useAgoraStore()
    await store.loadUpcoming()
    await store.loadPast()
    await store.loadOlimpo()
    store.resetOlimpo()
    expect(store.selection).toBeNull()
    expect(store.olimpoMeta).toBeNull()
    expect(store.olimpoPeriods).toEqual({})
    expect(store.boards).toEqual({})
    expect(store.olimpoStatus).toBe('idle')
    expect(store.upcoming).toHaveLength(1)
    expect(store.upcomingStatus).toBe('ok')
    expect(store.past).toHaveLength(1)
    expect(store.unseenCount).toBe(1)
  })

  it('resetOlimpo descarta un pedido del Olimpo en vuelo pero no uno de encuentros', async () => {
    const olimpo = deferred<{ data: OlimpoResponse }>()
    const enc = deferred<{ data: unknown }>()
    get.mockImplementation((url: string) =>
      url === '/members/aura/olimpo' ? olimpo.promise : enc.promise,
    )
    const store = useAgoraStore()
    const pendingOlimpo = store.loadOlimpo()
    const pendingUpcoming = store.loadUpcoming()
    store.resetOlimpo()
    olimpo.resolve({ data: olimpoRes({}) })
    enc.resolve({ data: { items: [item(1)], unseenCount: 0 } })
    expect(await pendingOlimpo).toBe('stale')
    expect(await pendingUpcoming).toBe('ok')
    expect(store.selection).toBeNull()
    expect(store.boards).toEqual({})
    expect(store.olimpoMeta).toBeNull()
    expect(store.upcoming).toHaveLength(1)
  })

  it('después de resetOlimpo la misma combinación se vuelve a pedir (no hay memoria de la visita anterior)', async () => {
    get.mockResolvedValue({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    store.resetOlimpo()
    await store.loadOlimpo()
    expect(olimpoCalls()).toBe(2)
    expect(olimpoParams(1)).toEqual({})
  })

  it('reset() vacía todo y descarta lo que esté en vuelo, también del Olimpo', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/members/encuentros/upcoming')
        return { data: { items: [item(1, true)], unseenCount: 1 } }
      if (url === '/members/encuentros/past') return { data: { items: [pastItem(5)] } }
      return { data: olimpoRes({}) }
    })
    const store = useAgoraStore()
    await store.loadUpcoming()
    await store.loadPast()
    await store.loadOlimpo()
    store.reset()
    expect(store.upcoming).toEqual([])
    expect(store.upcomingStatus).toBe('idle')
    expect(store.past).toEqual([])
    expect(store.unseenCount).toBe(0)
    expect(store.selection).toBeNull()
    expect(store.olimpoMeta).toBeNull()
    expect(store.boards).toEqual({})

    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReset()
    get.mockReturnValue(d.promise)
    const pending = store.loadOlimpo()
    store.cleanup()
    d.resolve({ data: olimpoRes({}) })
    expect(await pending).toBe('stale')
    expect(store.boards).toEqual({})
    expect(store.selection).toBeNull()
  })
})

describe('useAgoraStore: la lista cerrada para la pieza quieta (sketch 051)', () => {
  const CLOSED_KEY = 'semana|12|pasada'

  async function withSelection() {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    return store
  }

  it('olimpoClosedKey es la clave de la misma tabla y sede en el período pasado', () => {
    expect(olimpoClosedKey({ table: 'semana', scope: '12', period: 'esta' })).toBe(CLOSED_KEY)
  })

  it('pide periodo=pasada con la tabla y la sede elegidas y NO cambia la selección', async () => {
    const store = await withSelection()
    const before = { ...store.selection }
    get.mockResolvedValueOnce({ data: olimpoRes({ period: 'pasada', names: ['Beto'] }) })
    expect(await store.loadClosedBoard()).toBe('ok')
    expect(olimpoParams(1)).toEqual({ tabla: 'semana', sede: '12', periodo: 'pasada' })
    expect(store.selection).toEqual(before)
    expect(store.boards[CLOSED_KEY]?.status).toBe('ok')
    expect(store.boards[CLOSED_KEY]?.data?.rows[0]?.firstName).toBe('Beto')
  })

  it('no pide dos veces: ni con la lista ya cargada ni con la primera en vuelo', async () => {
    const store = await withSelection()
    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValueOnce(d.promise)
    const first = store.loadClosedBoard()
    const second = store.loadClosedBoard()
    expect(store.boards[CLOSED_KEY]?.status).toBe('loading')
    d.resolve({ data: olimpoRes({ period: 'pasada' }) })
    expect(await first).toBe('ok')
    expect(await second).toBe('ok')
    expect(await store.loadClosedBoard()).toBe('ok')
    expect(olimpoCalls()).toBe(2)
  })

  it('un error de la cerrada no pone en error la lista de ahora ni el estado del Olimpo, y se puede reintentar', async () => {
    const store = await withSelection()
    const nowKey = olimpoComboKey({ table: 'semana', scope: '12', period: 'esta' })
    get.mockRejectedValueOnce(axiosError(500))
    expect(await store.loadClosedBoard()).toBe('error')
    expect(store.boards[CLOSED_KEY]?.status).toBe('error')
    expect(store.boards[nowKey]?.status).toBe('ok')
    expect(store.olimpoStatus).toBe('ok')
    expect(store.selection?.period).toBe('esta')
    get.mockResolvedValueOnce({ data: olimpoRes({ period: 'pasada' }) })
    expect(await store.loadClosedBoard()).toBe('ok')
    expect(store.boards[CLOSED_KEY]?.status).toBe('ok')
  })

  it('al cambiar de tabla la lista cerrada de la tabla anterior no es la de la nueva', async () => {
    const store = await withSelection()
    get.mockResolvedValueOnce({ data: olimpoRes({ period: 'pasada', names: ['Beto'] }) })
    await store.loadClosedBoard()
    get.mockResolvedValueOnce({ data: olimpoRes({ table: 'mes' }) })
    await store.loadOlimpo({ table: 'mes' })
    expect(store.selection?.table).toBe('mes')
    const sel = store.selection
    expect(sel).not.toBeNull()
    if (!sel) return
    expect(store.boards[olimpoClosedKey(sel)]).toBeUndefined()
    expect(store.boards[CLOSED_KEY]?.status).toBe('ok')
  })

  it('sin selección no pide nada', async () => {
    const store = useAgoraStore()
    expect(await store.loadClosedBoard()).toBe('ok')
    expect(get).not.toHaveBeenCalled()
  })

  it('una respuesta que llega después de resetOlimpo se descarta', async () => {
    const store = await withSelection()
    const d = deferred<{ data: OlimpoResponse }>()
    get.mockReturnValueOnce(d.promise)
    const pending = store.loadClosedBoard()
    store.resetOlimpo()
    d.resolve({ data: olimpoRes({ period: 'pasada' }) })
    expect(await pending).toBe('stale')
    expect(store.boards).toEqual({})
  })

  it('sin acceso a la lista cerrada la entrada queda en error, sin lista', async () => {
    const store = await withSelection()
    get.mockResolvedValueOnce({
      data: {
        ...olimpoRes({ period: 'pasada' }),
        access: { canSee: false, reason: 'oculto' },
        board: null,
      },
    })
    expect(await store.loadClosedBoard()).toBe('ok')
    expect(store.boards[CLOSED_KEY]).toEqual({ status: 'error', data: null })
  })
})

// ── Desglose de una fila del Olimpo (2026-12-08) ────────────────────────────

describe('useAgoraStore: el desglose de una fila', () => {
  const URL = '/members/aura/olimpo/desglose'
  const SEL = { table: 'semana', scope: '12', period: 'esta' } as const
  const DATA = {
    total: 24,
    lines: [
      { key: 'asistencia', label: 'Asistencia a clase', aura: 20 },
      { key: 'recibida', label: 'Aura recibida', aura: 4 },
    ],
  }

  it('pide con la tabla, la sede, el período y la clave de la fila, y devuelve lo que manda el servidor', async () => {
    const store = useAgoraStore()
    get.mockResolvedValueOnce({ data: DATA })
    expect(await store.loadOlimpoBreakdown(SEL, 'clave-de-la-fila')).toEqual({
      status: 'ok',
      data: DATA,
    })
    expect(get).toHaveBeenCalledWith(URL, {
      params: { tabla: 'semana', sede: '12', periodo: 'esta', ref: 'clave-de-la-fila' },
    })
  })

  it('no guarda nada: no toca la selección ni las listas, y cada toque vuelve a pedir', async () => {
    get.mockResolvedValueOnce({ data: olimpoRes({}) })
    const store = useAgoraStore()
    await store.loadOlimpo()
    const selection = { ...store.selection }
    const boards = { ...store.boards }
    get.mockResolvedValue({ data: DATA })
    await store.loadOlimpoBreakdown(SEL, 'clave')
    await store.loadOlimpoBreakdown(SEL, 'clave')
    expect(get.mock.calls.filter((c) => c[0] === URL)).toHaveLength(2)
    expect(store.selection).toEqual(selection)
    expect(store.boards).toEqual(boards)
  })

  it('404: esa persona ya no figura en la tabla ("gone"), sin loguear una falla', async () => {
    const store = useAgoraStore()
    get.mockRejectedValueOnce(axiosError(404))
    expect(await store.loadOlimpoBreakdown(SEL, 'clave')).toEqual({ status: 'gone' })
    expect(warn).not.toHaveBeenCalled()
  })

  it('otra falla (500, sin red) es "error", se loguea y no lanza', async () => {
    const store = useAgoraStore()
    get.mockRejectedValueOnce(axiosError(500))
    expect(await store.loadOlimpoBreakdown(SEL, 'clave')).toEqual({ status: 'error' })
    get.mockRejectedValueOnce(new Error('Network Error'))
    expect(await store.loadOlimpoBreakdown(SEL, 'clave')).toEqual({ status: 'error' })
    expect(warn).toHaveBeenCalledTimes(2)
  })

  it('una respuesta que llega después de vaciar el Olimpo se descarta ("stale"), haya salido bien o mal', async () => {
    const store = useAgoraStore()
    const ok = deferred<{ data: typeof DATA }>()
    get.mockReturnValueOnce(ok.promise)
    const first = store.loadOlimpoBreakdown(SEL, 'clave')
    store.resetOlimpo()
    ok.resolve({ data: DATA })
    expect(await first).toEqual({ status: 'stale' })

    const fail = deferred<{ data: typeof DATA }>()
    get.mockReturnValueOnce(fail.promise)
    const second = store.loadOlimpoBreakdown(SEL, 'clave')
    store.reset()
    fail.reject(axiosError(500))
    expect(await second).toEqual({ status: 'stale' })
  })

  it('una respuesta sin cuerpo no rompe: total 0 y sin renglones', async () => {
    const store = useAgoraStore()
    get.mockResolvedValueOnce({ data: null })
    expect(await store.loadOlimpoBreakdown(SEL, 'clave')).toEqual({
      status: 'ok',
      data: { total: 0, lines: [] },
    })
  })
})
