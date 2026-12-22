import { describe, it, expect, vi } from 'vitest'
import { AxiosError } from 'axios'
import { runShare, runShareLink, runShareVideo } from '../share-flow'
import type { RunShareDeps, RunShareLinkDeps, RunShareVideoDeps } from '../share-flow'
import type { SendOutcome } from '../send-image'
import type { ShareEventResult } from '../share-api'
import type { PieceKey } from '../types'

// Fase 223, plan 12 (T-223-53): el gesto del botón Compartir. Lo que fija: el menú se abre primero
// (dentro del gesto), el evento `shared` sale SOLO si el menú terminó en compartido (reemplaza D-31,
// 2026-12-12: cancelar no cuenta), el Aura que acredita el servidor llega al resultado, y ningún
// evento que falle frena al alumno.

vi.mock('src/boot/axios', () => ({ api: { get: vi.fn(), post: vi.fn() } }))

const KEY: PieceKey = { kind: 'invite', ref: 1 }
const BLOB = new Blob(['x'], { type: 'image/jpeg' })
const TEXT = 'Vení a entrenar https://example.test/i/ABC'

type PostEvent = RunShareDeps['postEvent']
type Send = RunShareDeps['send']

/** Promesa que se resuelve o rechaza a mano, para controlar el orden de los hechos. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (err: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeDeps(opts: {
  outcome: SendOutcome
  shared?: Promise<ShareEventResult>
  sharedResult?: Promise<ShareEventResult>
}) {
  const postEvent = vi.fn((key: PieceKey, event: string) => {
    void key
    if (event === 'shared') return opts.shared ?? Promise.resolve({ auraAwarded: 0 })
    return opts.sharedResult ?? Promise.resolve({ auraAwarded: 0 })
  })
  const send = vi.fn(() => Promise.resolve(opts.outcome))
  const deps: RunShareDeps = { postEvent: postEvent as unknown as PostEvent, send: send as Send }
  return { deps, postEvent, send }
}

// 2026-12-21: con qué salió la pieza viaja pegado al evento `shared`, por los dos caminos.
describe('runShare: con qué salió la pieza', () => {
  const LOOK = { media: 'photo' } as const

  it('con compartido, "shared" lleva el dato y la app elegida va aparte, sin él', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: 'com.whatsapp', withImage: true }
    const { deps, postEvent } = makeDeps({ outcome })
    await runShare({ key: KEY, blob: BLOB, text: TEXT, look: LOOK }, deps)
    expect(postEvent.mock.calls).toEqual([
      [KEY, 'shared', null, LOOK],
      [KEY, 'shared_result', 'com.whatsapp'],
    ])
  })

  it('si el alumno se va a otra app (Android), el "shared" temprano también lo lleva', async () => {
    const menu = deferred<SendOutcome>()
    let leave!: () => void
    const left = new Promise<void>((resolve) => {
      leave = resolve
    })
    const postEvent = vi.fn(() => Promise.resolve({ auraAwarded: 2 }))
    const run = runShare(
      { key: KEY, blob: BLOB, text: TEXT, look: { media: 'none', background: 'barra' } },
      {
        postEvent: postEvent as unknown as PostEvent,
        send: vi.fn(() => menu.promise),
        watchLeave: () => ({ left, stop: vi.fn() }),
      },
    )
    leave()
    for (let i = 0; i < 5; i++) await Promise.resolve()
    expect(postEvent.mock.calls).toEqual([
      [KEY, 'shared', null, { media: 'none', background: 'barra' }],
    ])
    menu.resolve({ kind: 'canceled' })
    await run
    expect(postEvent).toHaveBeenCalledTimes(1)
  })

  it('cancelar el menú no manda nada, con dato o sin él', async () => {
    const { deps, postEvent } = makeDeps({ outcome: { kind: 'canceled' } })
    await runShare({ key: KEY, blob: BLOB, text: TEXT, look: LOOK }, deps)
    expect(postEvent).not.toHaveBeenCalled()
  })

  it('sin el dato la llamada es la de siempre', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: null, withImage: true }
    const { deps, postEvent } = makeDeps({ outcome })
    await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(postEvent.mock.calls).toEqual([[KEY, 'shared']])
  })
})

describe('runShare', () => {
  it('abre el menú primero y, con compartido, recién ahí manda "shared" y espera su Aura', async () => {
    const event = deferred<ShareEventResult>()
    const outcome: SendOutcome = { kind: 'shared', target: null, withImage: true }
    const { deps, postEvent, send } = makeDeps({ outcome, shared: event.promise })
    const run = runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    await Promise.resolve()
    await Promise.resolve()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(BLOB, TEXT)
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
    event.resolve({ auraAwarded: 2 })
    await expect(run).resolves.toEqual({ outcome, auraAwarded: 2, rejected: false })
  })

  it('el envío sale antes que el evento (el menú no espera a la red)', async () => {
    const order: string[] = []
    const postEvent = vi.fn(() => {
      order.push('event')
      return Promise.resolve({ auraAwarded: 0 })
    })
    const send = vi.fn(() => {
      order.push('send')
      return Promise.resolve<SendOutcome>({ kind: 'shared', target: null, withImage: true })
    })
    await runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      { postEvent: postEvent as unknown as PostEvent, send },
    )
    expect(order).toEqual(['send', 'event'])
  })

  it('"shared_result" sale después de "shared"', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: 'com.whatsapp', withImage: true }
    const { deps, postEvent } = makeDeps({ outcome })
    await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(postEvent.mock.calls.map((c) => c[1])).toEqual(['shared', 'shared_result'])
  })

  it('compartido con app elegida: devuelve el resultado y manda "shared_result" con el target', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: 'com.whatsapp', withImage: true }
    const { deps, postEvent } = makeDeps({ outcome, shared: Promise.resolve({ auraAwarded: 2 }) })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result).toEqual({ outcome, auraAwarded: 2, rejected: false })
    expect(postEvent).toHaveBeenCalledTimes(2)
    expect(postEvent).toHaveBeenLastCalledWith(KEY, 'shared_result', 'com.whatsapp')
  })

  it('compartido sin app conocida: no manda "shared_result"', async () => {
    const { deps, postEvent } = makeDeps({
      outcome: { kind: 'shared', target: null, withImage: false },
    })
    await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(postEvent).toHaveBeenCalledTimes(1)
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
  })

  it.each<SendOutcome>([{ kind: 'canceled' }, { kind: 'downloaded' }, { kind: 'failed' }])(
    '%o: no cuenta como compartido: ningún evento, 0 de Aura, no rechazado',
    async (outcome) => {
      const { deps, postEvent } = makeDeps({ outcome, shared: Promise.resolve({ auraAwarded: 2 }) })
      const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
      expect(postEvent).not.toHaveBeenCalled()
      expect(result).toEqual({ outcome, auraAwarded: 0, rejected: false })
    },
  )

  it('si "shared" falla: no lanza, el envío se hace igual y el Aura es 0', async () => {
    const { deps, send } = makeDeps({
      outcome: { kind: 'shared', target: null, withImage: true },
      shared: Promise.reject(new Error('sin red')),
    })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(send).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      outcome: { kind: 'shared', target: null, withImage: true },
      auraAwarded: 0,
      rejected: false,
    })
  })

  it('si "shared_result" falla: no afecta el resultado ni lanza', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: 'com.whatsapp', withImage: true }
    const { deps, postEvent } = makeDeps({
      outcome,
      shared: Promise.resolve({ auraAwarded: 2 }),
      sharedResult: Promise.reject(new Error('sin red')),
    })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    // Deja correr el rechazo atajado: no tiene que quedar sin manejar.
    await Promise.resolve()
    expect(postEvent).toHaveBeenCalledTimes(2)
    expect(result).toEqual({ outcome, auraAwarded: 2, rejected: false })
  })

  it('devuelve el número de Aura que mandó el servidor', async () => {
    const { deps } = makeDeps({
      outcome: { kind: 'shared', target: null, withImage: true },
      shared: Promise.resolve({ auraAwarded: 5 }),
    })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result.auraAwarded).toBe(5)
  })

  it('un Aura que no es número cuenta como 0', async () => {
    const { deps } = makeDeps({
      outcome: { kind: 'shared', target: null, withImage: true },
      shared: Promise.resolve({ auraAwarded: undefined as unknown as number }),
    })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result.auraAwarded).toBe(0)
  })
})

/** Un error de axios con la respuesta del servidor (o un corte de red si no hay `status`). */
function axiosError(status?: number): AxiosError {
  const response =
    status === undefined
      ? undefined
      : ({ status, data: {}, statusText: '', headers: {}, config: {} } as AxiosError['response'])
  return new AxiosError('fallo', 'ERR_BAD_REQUEST', undefined, null, response)
}

describe('runShare: el servidor rechaza el evento «shared» (fase 227, A11)', () => {
  const OUTCOME: SendOutcome = { kind: 'shared', target: null, withImage: true }

  it('con un 400 el menú igual se abrió y el resultado trae rejected: true y 0 de Aura', async () => {
    const { deps, send } = makeDeps({ outcome: OUTCOME, shared: Promise.reject(axiosError(400)) })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(send).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ outcome: OUTCOME, auraAwarded: 0, rejected: true })
  })

  it.each([500, 429, 403])('con un %i no es un período cerrado: rejected false', async (status) => {
    const { deps } = makeDeps({ outcome: OUTCOME, shared: Promise.reject(axiosError(status)) })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result.rejected).toBe(false)
  })

  it('un corte de red (sin respuesta) tampoco lo es', async () => {
    const { deps } = makeDeps({ outcome: OUTCOME, shared: Promise.reject(axiosError()) })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result.rejected).toBe(false)
  })

  it('con éxito rejected es false', async () => {
    const { deps } = makeDeps({ outcome: OUTCOME, shared: Promise.resolve({ auraAwarded: 2 }) })
    const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    expect(result.rejected).toBe(false)
  })

  it('runShareLink lo propaga igual', async () => {
    const postEvent = vi.fn(() => Promise.reject(axiosError(400)))
    const sendText = vi.fn(() => Promise.resolve(OUTCOME))
    const result = await runShareLink(
      { key: KEY, text: TEXT },
      { postEvent: postEvent as unknown as PostEvent, sendText },
    )
    expect(sendText).toHaveBeenCalledTimes(1)
    expect(result.rejected).toBe(true)
  })
})

describe('runShareLink (respaldo sin imagen)', () => {
  type SendText = RunShareLinkDeps['sendText']

  function makeLinkDeps(opts: {
    outcome: SendOutcome
    shared?: Promise<ShareEventResult>
    sharedResult?: Promise<ShareEventResult>
  }) {
    const postEvent = vi.fn((key: PieceKey, event: string) => {
      void key
      if (event === 'shared') return opts.shared ?? Promise.resolve({ auraAwarded: 0 })
      return opts.sharedResult ?? Promise.resolve({ auraAwarded: 0 })
    })
    const sendText = vi.fn(() => Promise.resolve(opts.outcome))
    const deps: RunShareLinkDeps = {
      postEvent: postEvent as unknown as PostEvent,
      sendText: sendText as SendText,
    }
    return { deps, postEvent, sendText }
  }

  it('abre el menú de texto con el texto completo y, con compartido, manda "shared"', async () => {
    const order: string[] = []
    const outcome: SendOutcome = { kind: 'shared', target: null, withImage: false }
    const postEvent = vi.fn(() => {
      order.push('event')
      return Promise.resolve({ auraAwarded: 2 })
    })
    const sendText = vi.fn(() => {
      order.push('send')
      return Promise.resolve(outcome)
    })
    const result = await runShareLink(
      { key: KEY, text: TEXT },
      { postEvent: postEvent as unknown as PostEvent, sendText: sendText as SendText },
    )
    expect(sendText).toHaveBeenCalledWith(TEXT)
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
    expect(order).toEqual(['send', 'event'])
    expect(result).toEqual({ outcome, auraAwarded: 2, rejected: false })
  })

  it('con app elegida reporta "shared_result" igual que el botón normal', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: 'com.whatsapp', withImage: false }
    const { deps, postEvent } = makeLinkDeps({ outcome })
    await runShareLink({ key: KEY, text: TEXT }, deps)
    expect(postEvent).toHaveBeenLastCalledWith(KEY, 'shared_result', 'com.whatsapp')
  })

  it('si el evento falla no lanza y el menú se abre igual', async () => {
    const { deps, sendText } = makeLinkDeps({
      outcome: { kind: 'shared', target: null, withImage: false },
      shared: Promise.reject(new Error('sin red')),
    })
    const result = await runShareLink({ key: KEY, text: TEXT }, deps)
    expect(sendText).toHaveBeenCalledTimes(1)
    expect(result.auraAwarded).toBe(0)
  })

  it('cancelar y failed se devuelven tal cual, sin ningún evento y sin Aura', async () => {
    // `unconfirmed` (navegador de Windows: el menú se abrió y no se sabe si compartió) tampoco cuenta.
    for (const outcome of [
      { kind: 'canceled' },
      { kind: 'failed' },
      { kind: 'unconfirmed' },
    ] as SendOutcome[]) {
      const { deps, postEvent } = makeLinkDeps({
        outcome,
        shared: Promise.resolve({ auraAwarded: 2 }),
      })
      const result = await runShareLink({ key: KEY, text: TEXT }, deps)
      expect(result).toEqual({ outcome, auraAwarded: 0, rejected: false })
      expect(postEvent).not.toHaveBeenCalled()
    }
  })
})

// 2026-12-17: en Android el plugin recién contesta cuando el alumno vuelve a El Templo. Si con el
// menú abierto la app queda detrás de otra (eligió WhatsApp), `shared` sale en ese momento: el
// alumno puede no volver nunca. Lo que fija: sale una sola vez, sin esperar al menú, y la app
// elegida se reporta cuando el menú contesta.
describe('salida a otra app con el menú abierto (Android)', () => {
  /** Salida a mano: `leave()` simula que la app quedó detrás de otra. */
  function makeWatch() {
    const left = deferred<void>()
    const stop = vi.fn()
    const watchLeave = vi.fn(() => ({ left: left.promise, stop }))
    return { watchLeave, stop, leave: () => left.resolve() }
  }

  async function flush() {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }

  it('el alumno se va y no vuelve: "shared" sale igual, sin esperar al menú', async () => {
    const menu = deferred<SendOutcome>()
    const postEvent = vi.fn(() => Promise.resolve({ auraAwarded: 2 }))
    const send = vi.fn(() => menu.promise)
    const watch = makeWatch()
    const run = runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      { postEvent: postEvent as unknown as PostEvent, send, watchLeave: watch.watchLeave },
    )
    await flush()
    expect(postEvent).not.toHaveBeenCalled()

    watch.leave()
    await flush()
    // El menú nunca contestó y el compartido ya quedó registrado.
    expect(postEvent).toHaveBeenCalledTimes(1)
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')

    // Cuando vuelve, el menú contesta con la app elegida: solo se reporta la app, no otro `shared`.
    menu.resolve({ kind: 'shared', target: 'com.whatsapp', withImage: true })
    const result = await run
    expect(result).toEqual({
      outcome: { kind: 'shared', target: 'com.whatsapp', withImage: true },
      auraAwarded: 2,
      rejected: false,
    })
    expect(postEvent.mock.calls).toEqual([
      [KEY, 'shared'],
      [KEY, 'shared_result', 'com.whatsapp'],
    ])
    expect(watch.stop).toHaveBeenCalled()
  })

  it('si al volver el menú dice cancelado, el compartido ya contado se queda (sin app elegida)', async () => {
    const menu = deferred<SendOutcome>()
    const postEvent = vi.fn(() => Promise.resolve({ auraAwarded: 2 }))
    const watch = makeWatch()
    const run = runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      {
        postEvent: postEvent as unknown as PostEvent,
        send: () => menu.promise,
        watchLeave: watch.watchLeave,
      },
    )
    watch.leave()
    await flush()
    menu.resolve({ kind: 'canceled' })
    const result = await run
    expect(result).toEqual({ outcome: { kind: 'canceled' }, auraAwarded: 2, rejected: false })
    expect(postEvent).toHaveBeenCalledTimes(1)
  })

  it('el rechazo del servidor (400) en la salida temprana llega al resultado', async () => {
    const menu = deferred<SendOutcome>()
    const postEvent = vi.fn(() => Promise.reject(axiosError(400)))
    const watch = makeWatch()
    const run = runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      {
        postEvent: postEvent as unknown as PostEvent,
        send: () => menu.promise,
        watchLeave: watch.watchLeave,
      },
    )
    watch.leave()
    await flush()
    menu.resolve({ kind: 'shared', target: null, withImage: true })
    const result = await run
    expect(result.rejected).toBe(true)
    expect(result.auraAwarded).toBe(0)
  })

  it('si el menú contesta antes de salir, todo sigue como siempre y deja de escuchar', async () => {
    const outcome: SendOutcome = { kind: 'shared', target: null, withImage: true }
    const { deps, postEvent } = makeDeps({ outcome, shared: Promise.resolve({ auraAwarded: 2 }) })
    const watch = makeWatch()
    const result = await runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      { ...deps, watchLeave: watch.watchLeave },
    )
    expect(result).toEqual({ outcome, auraAwarded: 2, rejected: false })
    expect(postEvent).toHaveBeenCalledTimes(1)
    expect(watch.stop).toHaveBeenCalledTimes(1)

    // Una salida posterior (el alumno sale de la app después) ya no registra nada.
    watch.leave()
    await flush()
    expect(postEvent).toHaveBeenCalledTimes(1)
  })

  it('cancelar sin haber salido de la app sigue sin contar', async () => {
    const { deps, postEvent } = makeDeps({ outcome: { kind: 'canceled' } })
    const watch = makeWatch()
    const result = await runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      { ...deps, watchLeave: watch.watchLeave },
    )
    expect(result).toEqual({ outcome: { kind: 'canceled' }, auraAwarded: 0, rejected: false })
    expect(postEvent).not.toHaveBeenCalled()
    expect(watch.stop).toHaveBeenCalledTimes(1)
  })

  it('el respaldo de solo link también registra al salir', async () => {
    const menu = deferred<SendOutcome>()
    const postEvent = vi.fn(() => Promise.resolve({ auraAwarded: 2 }))
    const watch = makeWatch()
    const run = runShareLink(
      { key: KEY, text: TEXT },
      {
        postEvent: postEvent as unknown as PostEvent,
        sendText: () => menu.promise,
        watchLeave: watch.watchLeave,
      },
    )
    watch.leave()
    await flush()
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
    menu.resolve({ kind: 'shared', target: null, withImage: false })
    await expect(run).resolves.toEqual({
      outcome: { kind: 'shared', target: null, withImage: false },
      auraAwarded: 2,
      rejected: false,
    })
    expect(postEvent).toHaveBeenCalledTimes(1)
  })
})

// Fase 229 (plan 08): el mismo gesto con el MP4, registrado con `media: 'video'`.
describe('runShareVideo', () => {
  const URI = 'file:///cache/share-video/salida.mp4'
  const LOOK = { media: 'video' }
  type PostEventV = RunShareVideoDeps['postEvent']

  function videoDeps(outcome: SendOutcome, shared?: Promise<ShareEventResult>) {
    const postEvent = vi.fn((_key: PieceKey, event: string) =>
      event === 'shared' && shared ? shared : Promise.resolve({ auraAwarded: 3 }),
    )
    const sendVideo = vi.fn(() => Promise.resolve(outcome))
    const deps: RunShareVideoDeps = {
      postEvent: postEvent as unknown as PostEventV,
      sendVideo,
      watchLeave: () => ({ left: new Promise<void>(() => undefined), stop: vi.fn() }),
    }
    return { deps, postEvent, sendVideo }
  }

  it('shared: manda el evento con media video, sin background, y la app elegida aparte', async () => {
    const { deps, postEvent, sendVideo } = videoDeps({
      kind: 'shared',
      target: 'com.whatsapp',
      withImage: true,
    })
    const result = await runShareVideo({ key: KEY, uri: URI, text: TEXT }, deps)
    expect(sendVideo).toHaveBeenCalledWith(URI, TEXT)
    expect(postEvent.mock.calls).toEqual([
      [KEY, 'shared', null, LOOK],
      [KEY, 'shared_result', 'com.whatsapp'],
    ])
    expect(result.auraAwarded).toBe(3)
    expect(result.rejected).toBe(false)
  })

  it.each([{ kind: 'canceled' }, { kind: 'failed' }] as SendOutcome[])(
    '%o: no manda nada',
    async (outcome) => {
      const { deps, postEvent } = videoDeps(outcome)
      const result = await runShareVideo({ key: KEY, uri: URI, text: TEXT }, deps)
      expect(postEvent).not.toHaveBeenCalled()
      expect(result).toEqual({ outcome, auraAwarded: 0, rejected: false })
    },
  )

  it('un 400 del servidor da rejected', async () => {
    const { deps } = videoDeps(
      { kind: 'shared', target: null, withImage: true },
      Promise.reject(axiosError(400)),
    )
    const result = await runShareVideo({ key: KEY, uri: URI, text: TEXT }, deps)
    expect(result.rejected).toBe(true)
    expect(result.auraAwarded).toBe(0)
  })

  it('el alumno sale a otra app antes de que el menú conteste: registra temprano', async () => {
    const menu = deferred<SendOutcome>()
    const left = deferred<void>()
    const postEvent = vi.fn(() => Promise.resolve({ auraAwarded: 2 }))
    const run = runShareVideo(
      { key: KEY, uri: URI, text: TEXT },
      {
        postEvent: postEvent as unknown as PostEventV,
        sendVideo: () => menu.promise,
        watchLeave: () => ({ left: left.promise, stop: vi.fn() }),
      },
    )
    for (let i = 0; i < 5; i++) await Promise.resolve()
    expect(postEvent).not.toHaveBeenCalled()
    left.resolve()
    for (let i = 0; i < 5; i++) await Promise.resolve()
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared', null, LOOK)
    menu.resolve({ kind: 'canceled' })
    const result = await run
    expect(result.auraAwarded).toBe(2)
    expect(postEvent).toHaveBeenCalledTimes(1)
  })
})
