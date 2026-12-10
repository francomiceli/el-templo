import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import type { PieceInvite, ShareContext } from '../types'
import type { YearCard, YearCardSpec, YearSummaryResponse } from '../year-types'

// Fase 225, plan 09 (D-13, D-15, D-25, T-225-21): la lógica de la pantalla /mi-2026 sin montar
// componentes. Lo que fija: bienvenida sin Aura ni presentación, `presented` una sola vez, el
// contexto de cada tarjeta, la ventana de composiciones (la actual y la siguiente, nunca más de
// una a la vez ni más de dos URLs vivas), la revocación de URLs al salir, el interruptor del
// código y el Aura que acredita el servidor.

const mocks = vi.hoisted(() => ({
  fetchYearSummary: vi.fn(),
  fetchShareContext: vi.fn(),
  composeYearCard: vi.fn(),
  runShare: vi.fn(),
  sendPresented: vi.fn(),
  logError: vi.fn(),
  logWarn: vi.fn(),
}))

vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../year-api', () => ({ fetchYearSummary: mocks.fetchYearSummary }))
vi.mock('../share-api', () => ({ fetchShareContext: mocks.fetchShareContext }))
vi.mock('../compose-year-card', () => ({ composeYearCard: mocks.composeYearCard }))
vi.mock('../share-flow', () => ({ runShare: mocks.runShare }))
vi.mock('../present-piece', () => ({ sendPresented: mocks.sendPresented }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({
    debug: vi.fn(),
    info: vi.fn(),
    warn: mocks.logWarn,
    error: mocks.logError,
  }),
}))

import { useYear2026 } from '../useYear2026'

// ─── datos ───────────────────────────────────────────────────────────────────

const CARD_1: YearCard = { n: 1, ref: 20261, sessions: 36, weeks: 23, recordWeek: 4 }
const CARD_2: YearCard = {
  n: 2,
  ref: 20262,
  hour: '07:00',
  band: null,
  atHeroCount: 14,
  weekday: 2,
  earlyLate: null,
}
const CARD_3: YearCard = { n: 3, ref: 20263, branch: { percent: 10, name: 'Moreno' }, all: 15 }
const CARD_4: YearCard = {
  n: 4,
  ref: 20264,
  lines: [
    { family: 'plank', unit: 'minutes', atLeast: 10 },
    { family: 'squats', unit: 'reps', atLeast: 1000 },
  ],
}
const CARD_5: YearCard = {
  n: 5,
  ref: 20265,
  aura: 229,
  activities: 3,
  checkIns: null,
  auraGiven: null,
  auraReceived: null,
}
const CARD_6: YearCard = {
  n: 6,
  ref: 20266,
  sessions: 36,
  weeks: 23,
  hour: '07:00',
  aura: null,
}

function presentation(cards: YearCard[]): YearSummaryResponse {
  return {
    eligible: true,
    year: 2026,
    sessions: 36,
    reachedFloor: true,
    entry: 'presentation',
    tenure: { months: 7, weeks: 30 },
    cards,
  }
}

function welcome(): YearSummaryResponse {
  return {
    eligible: true,
    year: 2026,
    sessions: 4,
    reachedFloor: false,
    entry: 'welcome',
    tenure: { months: 0, weeks: 3 },
    cards: [],
  }
}

function context(overrides: Partial<ShareContext> = {}): ShareContext {
  return {
    eligible: true,
    code: 'FRAN-7K2Q',
    shareUrl: 'https://eltemplo.test/i/FRAN-7K2Q',
    instagramHandle: 'eltemplomdp',
    accessesPerInvitation: 3,
    auraOffer: 2,
    ...overrides,
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

/** Deja correr las promesas pendientes (la cola de composición es una cadena de awaits). */
async function settle(): Promise<void> {
  for (let i = 0; i < 30; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
  for (let i = 0; i < 30; i++) await Promise.resolve()
}

// Estado de las URLs de objeto y de las composiciones en curso.
let live: Set<string>
let created: number
let composing: number
let maxComposing: number
let composeInvites: PieceInvite[]
let composeRefs: number[]

beforeEach(() => {
  Object.values(mocks).forEach((m) => m.mockReset())
  live = new Set()
  created = 0
  composing = 0
  maxComposing = 0
  composeInvites = []
  composeRefs = []
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
    const url = `blob:test/${++created}`
    live.add(url)
    return url
  })
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url: string) => {
    live.delete(url)
  })
  mocks.fetchShareContext.mockImplementation(() => Promise.resolve(context()))
  mocks.composeYearCard.mockImplementation(async (spec: YearCardSpec, invite: PieceInvite) => {
    composing++
    maxComposing = Math.max(maxComposing, composing)
    composeInvites.push(invite)
    composeRefs.push(spec.ref)
    await Promise.resolve()
    composing--
    return new Blob([`img-${spec.ref}`], { type: 'image/jpeg' })
  })
  mocks.sendPresented.mockResolvedValue(true)
  mocks.runShare.mockResolvedValue({ outcome: { kind: 'shared' }, auraAwarded: 2 })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useYear2026: carga', () => {
  it('quien no es elegible queda en "hidden" y no compone nada', async () => {
    mocks.fetchYearSummary.mockResolvedValue({ eligible: false })
    const year = useYear2026()
    await year.load()
    expect(year.phase.value).toBe('hidden')
    expect(mocks.composeYearCard).not.toHaveBeenCalled()
    expect(mocks.fetchShareContext).not.toHaveBeenCalled()
    year.cleanup()
  })

  it('un error de red deja la pantalla en "error" y se puede reintentar', async () => {
    mocks.fetchYearSummary.mockRejectedValueOnce(new Error('sin red'))
    const year = useYear2026()
    await year.load()
    expect(year.phase.value).toBe('error')
    expect(mocks.logWarn).toHaveBeenCalled()

    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    await year.load()
    expect(year.phase.value).toBe('ready')
    year.cleanup()
  })

  it('con presentación arma los pasos [presentación, tarjetas, cierre] y arranca en la presentación', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3]))
    const year = useYear2026()
    await year.load()
    expect(year.isWelcome.value).toBe(false)
    expect(year.steps.value.map((s) => s.kind)).toEqual([
      'presentation',
      'card',
      'card',
      'card',
      'closing',
    ])
    expect(year.stepIndex.value).toBe(0)
    year.cleanup()
  })

  it('manda `presented` de la entrada 20260 una sola vez', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026()
    await year.load()
    await year.load()
    expect(mocks.sendPresented).toHaveBeenCalledTimes(1)
    expect(mocks.sendPresented.mock.calls[0]?.[0]).toEqual({ kind: 'year', ref: 20260 })
    year.cleanup()
  })

  it('pide el contexto de cada tarjeta una sola vez, con su `ref`', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3]))
    const year = useYear2026()
    await year.load()
    year.next()
    year.next()
    const keys = mocks.fetchShareContext.mock.calls.map((c) => c[0])
    expect(keys).toEqual([
      { kind: 'year', ref: 20261 },
      { kind: 'year', ref: 20262 },
      { kind: 'year', ref: 20263 },
    ])
    year.cleanup()
  })

  it('`startAt` 1 entra directo a la primera tarjeta', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    expect(year.step.value).toEqual({ kind: 'card', index: 0 })
    year.cleanup()
  })

  it('`startAt` fuera de rango se acota a los pasos que hay', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    const year = useYear2026({ startAt: 99 })
    await year.load()
    expect(year.step.value.kind).toBe('closing')
    year.cleanup()
  })

  it('un contexto no elegible esconde la pantalla', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    mocks.fetchShareContext.mockResolvedValue(context({ eligible: false }))
    const year = useYear2026()
    await year.load()
    expect(year.phase.value).toBe('hidden')
    year.cleanup()
  })
})

describe('useYear2026: bienvenida (D-13)', () => {
  it('es una sola tarjeta (ref 20260), sin presentación, sin cierre y sin `presented`', async () => {
    mocks.fetchYearSummary.mockResolvedValue(welcome())
    const year = useYear2026()
    await year.load()
    expect(year.isWelcome.value).toBe(true)
    expect(year.steps.value).toEqual([{ kind: 'welcome' }])
    expect(year.cards.value).toHaveLength(1)
    expect(year.cards.value[0]?.spec.ref).toBe(20260)
    expect(year.cards.value[0]?.spec.welcome).toBe(true)
    expect(mocks.sendPresented).not.toHaveBeenCalled()
    year.cleanup()
  })

  it('no suma Aura aunque el servidor ofrezca: sin contador ni fichas', async () => {
    mocks.fetchYearSummary.mockResolvedValue(welcome())
    mocks.fetchShareContext.mockResolvedValue(context({ auraOffer: 2 }))
    const year = useYear2026()
    await year.load()
    await settle()
    expect(year.auraTotal.value).toBe(0)
    expect(year.auraMax.value).toBe(0)
    expect(year.showAura.value).toBe(false)
    year.cleanup()
  })
})

describe('useYear2026: Aura (D-15)', () => {
  it('`auraOffer` null es una ficha hecha y suma al contador; el resto queda por sumar', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3]))
    mocks.fetchShareContext.mockImplementation((key: { ref: number }) =>
      Promise.resolve(context({ auraOffer: key.ref === 20262 ? null : 2 })),
    )
    const year = useYear2026()
    await year.load()
    expect(year.showAura.value).toBe(true)
    expect(year.isDone(0)).toBe(false)
    expect(year.isDone(1)).toBe(true)
    expect(year.auraTotal.value).toBe(2)
    expect(year.auraMax.value).toBe(6)
    year.cleanup()
  })

  it('con las seis tarjetas: seis pasos entre presentación y cierre, Aura máxima 12 y título «3 de 6»', async () => {
    mocks.fetchYearSummary.mockResolvedValue(
      presentation([CARD_1, CARD_2, CARD_3, CARD_4, CARD_5, CARD_6]),
    )
    const year = useYear2026({ startAt: 3 })
    await year.load()
    expect(year.steps.value).toHaveLength(8)
    expect(year.steps.value.filter((s) => s.kind === 'card')).toHaveLength(6)
    expect(year.auraMax.value).toBe(12)
    expect(year.screenTitle.value).toBe('Mi constancia · 3 de 6')
    year.cleanup()
  })

  it('con las tarjetas 1, 2 y 6 la general es la tercera y el cierre usa su imagen', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_6]))
    const year = useYear2026({ startAt: 4 })
    await year.load()
    await settle()
    expect(year.step.value.kind).toBe('closing')
    expect(year.cards.value[2]?.spec.n).toBe(6)
    expect(year.cards.value[2]?.status).toBe('ready')
    year.prev()
    year.goToGeneral()
    expect(year.step.value).toEqual({ kind: 'card', index: 2 })
    year.cleanup()
  })

  it('con las seis tarjetas la general es la de n 6 (índice 5), no la de n 5', async () => {
    mocks.fetchYearSummary.mockResolvedValue(
      presentation([CARD_1, CARD_2, CARD_3, CARD_4, CARD_5, CARD_6]),
    )
    const year = useYear2026()
    await year.load()
    year.goToGeneral()
    expect(year.step.value).toEqual({ kind: 'card', index: 5 })
    expect(year.current.value?.spec.n).toBe(6)
    year.cleanup()
  })

  it('compartir una tarjeta acredita lo que devuelve el servidor: ficha, contador y pie', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    const before = year.footer.value
    const result = await year.share()
    expect(result?.auraAwarded).toBe(2)
    expect(year.isDone(0)).toBe(true)
    expect(year.auraTotal.value).toBe(2)
    expect(year.auraMax.value).toBe(4)
    expect(year.footer.value).not.toBe(before)
    expect(mocks.runShare).toHaveBeenCalledTimes(1)
    const input = mocks.runShare.mock.calls[0]?.[0]
    expect(input.key).toEqual({ kind: 'year', ref: 20261 })
    expect(input.blob).toBeInstanceOf(Blob)
    expect(input.text).toContain('https://eltemplo.test/i/FRAN-7K2Q')
    year.cleanup()
  })

  it('si el servidor no acredita (ya estaba cobrada), la ficha no pasa a hecha', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    mocks.runShare.mockResolvedValue({ outcome: { kind: 'shared' }, auraAwarded: 0 })
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    await year.share()
    expect(year.isDone(0)).toBe(false)
    expect(year.auraTotal.value).toBe(0)
    year.cleanup()
  })

  it('no comparte si la imagen todavía no está lista y no deja dos compartidos a la vez', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    const gate = deferred<Blob>()
    mocks.composeYearCard.mockImplementation(() => gate.promise)
    const year = useYear2026({ startAt: 1 })
    await year.load()
    expect(await year.share()).toBeNull()
    expect(mocks.runShare).not.toHaveBeenCalled()

    gate.resolve(new Blob(['x']))
    await settle()
    const slow = deferred<{ outcome: { kind: 'shared' }; auraAwarded: number }>()
    mocks.runShare.mockReturnValue(slow.promise)
    const first = year.share()
    expect(await year.share()).toBeNull()
    slow.resolve({ outcome: { kind: 'shared' }, auraAwarded: 2 })
    await first
    expect(mocks.runShare).toHaveBeenCalledTimes(1)
    year.cleanup()
  })
})

describe('useYear2026: imágenes (T-225-21)', () => {
  it('compone la tarjeta actual y la siguiente, de a una por vez', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    expect(composeRefs).toEqual([20261, 20262])
    expect(year.cards.value[0]?.status).toBe('ready')
    expect(year.cards.value[1]?.status).toBe('ready')
    expect(year.cards.value[2]?.status).toBe('pending')
    expect(maxComposing).toBe(1)
    year.cleanup()
  })

  it('al recorrer todas las tarjetas nunca hay más de 2 URLs vivas y las que salen se revocan', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3, CARD_6]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    for (let i = 0; i < 5; i++) {
      expect(live.size).toBeLessThanOrEqual(2)
      year.next()
      await settle()
    }
    expect(year.step.value.kind).toBe('closing')
    expect(live.size).toBeLessThanOrEqual(2)
    expect(maxComposing).toBeLessThanOrEqual(2)
    expect(created).toBeGreaterThan(live.size)
    year.cleanup()
  })

  it('volver a una tarjeta que salió de la ventana la vuelve a componer', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_3]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    year.next()
    year.next()
    await settle()
    expect(year.cards.value[0]?.url).toBeNull()
    year.prev()
    year.prev()
    await settle()
    expect(year.cards.value[0]?.status).toBe('ready')
    expect(year.cards.value[0]?.url).not.toBeNull()
    year.cleanup()
  })

  it('`cleanup()` revoca todas las URLs vivas', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    expect(live.size).toBe(2)
    year.cleanup()
    expect(live.size).toBe(0)
  })

  it('una composición que termina después de `cleanup()` no deja ninguna URL', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    const gate = deferred<Blob>()
    mocks.composeYearCard.mockImplementation(() => gate.promise)
    const year = useYear2026({ startAt: 1 })
    await year.load()
    year.cleanup()
    gate.resolve(new Blob(['tarde']))
    await settle()
    expect(created).toBe(0)
    expect(live.size).toBe(0)
  })

  it('si la composición rechaza, la tarjeta queda en error (con log) y "retry" la reintenta', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    mocks.composeYearCard.mockRejectedValueOnce(new Error('no cargó el relieve'))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    expect(year.phase.value).toBe('ready')
    expect(year.cards.value[0]?.status).toBe('error')
    expect(year.cards.value[0]?.url).toBeNull()
    expect(mocks.logError).toHaveBeenCalled()

    await year.retry(0)
    await settle()
    expect(year.cards.value[0]?.status).toBe('ready')
    year.cleanup()
  })

  it('si falla el contexto de una tarjeta, esa queda en error y el resto sigue; retry lo vuelve a pedir', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    mocks.fetchShareContext.mockImplementation((key: { ref: number }) =>
      key.ref === 20262 ? Promise.reject(new Error('timeout')) : Promise.resolve(context()),
    )
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    expect(year.phase.value).toBe('ready')
    expect(year.cards.value[0]?.status).toBe('ready')
    expect(year.cards.value[1]?.status).toBe('error')

    mocks.fetchShareContext.mockImplementation(() => Promise.resolve(context()))
    await year.retry(1)
    await settle()
    expect(year.cards.value[1]?.status).toBe('ready')
    year.cleanup()
  })
})

describe('useYear2026: interruptor del código (D-03)', () => {
  it('arranca encendido, con el código en todas las tarjetas', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    expect(year.withCode.value).toBe(true)
    expect(year.hasCode.value).toBe(true)
    expect(composeInvites.map((i) => i.code)).toEqual(['FRAN-7K2Q', 'FRAN-7K2Q'])
    expect(composeInvites[0]?.handle).toBe('eltemplomdp')
    expect(composeInvites[0]?.accesses).toBe(3)
    year.cleanup()
  })

  it('al apagarlo recompone las imágenes sin código y suelta las viejas', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    await settle()
    composeInvites.length = 0
    year.setWithCode(false)
    await settle()
    expect(year.withCode.value).toBe(false)
    expect(composeInvites.map((i) => i.code)).toEqual([null, null])
    expect(composeInvites[0]?.handle).toBe('eltemplomdp')
    expect(live.size).toBe(2)
    year.cleanup()
  })

  it('un interruptor que cambia mientras se compone descarta la imagen vieja', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    const gate = deferred<Blob>()
    mocks.composeYearCard.mockImplementationOnce(() => gate.promise)
    const year = useYear2026({ startAt: 1 })
    await year.load()
    year.setWithCode(false)
    gate.resolve(new Blob(['vieja']))
    await settle()
    expect(year.cards.value[0]?.status).toBe('ready')
    expect(live.size).toBe(1)
    expect(composeInvites.at(-1)?.code).toBeNull()
    year.cleanup()
  })

  it('sin código en el contexto no hay interruptor', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    mocks.fetchShareContext.mockResolvedValue(context({ code: null }))
    const year = useYear2026({ startAt: 1 })
    await year.load()
    expect(year.hasCode.value).toBe(false)
    year.cleanup()
  })
})

describe('useYear2026: pasos y tarjeta general', () => {
  it('`goToGeneral` va a la tarjeta 6 si existe, y si no a la primera', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2, CARD_6]))
    const year = useYear2026()
    await year.load()
    year.goToGeneral()
    expect(year.step.value).toEqual({ kind: 'card', index: 2 })
    year.cleanup()

    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const other = useYear2026()
    await other.load()
    other.goToGeneral()
    expect(other.step.value).toEqual({ kind: 'card', index: 0 })
    other.cleanup()
  })

  it('no se pasa de los extremos', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1]))
    const year = useYear2026()
    await year.load()
    year.prev()
    expect(year.stepIndex.value).toBe(0)
    year.next()
    year.next()
    year.next()
    expect(year.step.value.kind).toBe('closing')
    expect(year.stepIndex.value).toBe(2)
    year.cleanup()
  })

  it('el título de la pantalla lleva «i de n»', async () => {
    mocks.fetchYearSummary.mockResolvedValue(presentation([CARD_1, CARD_2]))
    const year = useYear2026({ startAt: 2 })
    await year.load()
    expect(year.screenTitle.value).toBe('Mi momento · 2 de 2')
    year.cleanup()
  })
})

describe('useYear2026: fuente', () => {
  it('no usa onUnmounted y expone cleanup()', async () => {
    const { readFileSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const source = readFileSync(fileURLToPath(new URL('../useYear2026.ts', import.meta.url)), 'utf8')
    expect(source).not.toContain('onUnmounted')
    expect(source).toContain('cleanup')
    expect(source).not.toMatch(/console\./)
  })
})
