import { describe, it, expect, vi } from 'vitest'
import { AxiosError } from 'axios'
import { runShare, runShareLink } from '../share-flow'
import type { RunShareDeps, RunShareLinkDeps } from '../share-flow'
import type { SendOutcome } from '../send-image'
import type { ShareEventResult } from '../share-api'
import type { PieceKey } from '../types'

// Fase 223, plan 12 (D-31, T-223-53): el gesto del botón Compartir. Lo que fija: el evento `shared`
// arranca antes de abrir el menú y sin esperarlo, el Aura que acredita el servidor llega al
// resultado, y ningún evento que falle frena al alumno.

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

describe('runShare', () => {
  it('manda "shared" y abre el menú sin esperar a que el evento vuelva', async () => {
    const event = deferred<ShareEventResult>()
    const { deps, postEvent, send } = makeDeps({
      outcome: { kind: 'canceled' },
      shared: event.promise,
    })
    const run = runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
    await Promise.resolve()
    await Promise.resolve()
    // El evento todavía no volvió y el menú ya se abrió.
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith(BLOB, TEXT)
    event.resolve({ auraAwarded: 2 })
    await expect(run).resolves.toEqual({
      outcome: { kind: 'canceled' },
      auraAwarded: 2,
      rejected: false,
    })
  })

  it('el evento sale antes que el envío', async () => {
    const order: string[] = []
    const postEvent = vi.fn(() => {
      order.push('event')
      return Promise.resolve({ auraAwarded: 0 })
    })
    const send = vi.fn(() => {
      order.push('send')
      return Promise.resolve<SendOutcome>({ kind: 'canceled' })
    })
    await runShare(
      { key: KEY, blob: BLOB, text: TEXT },
      { postEvent: postEvent as unknown as PostEvent, send },
    )
    expect(order).toEqual(['event', 'send'])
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
    '%o: el "shared" ya salió (D-31) y no se manda "shared_result"',
    async (outcome) => {
      const { deps, postEvent } = makeDeps({ outcome, shared: Promise.resolve({ auraAwarded: 2 }) })
      const result = await runShare({ key: KEY, blob: BLOB, text: TEXT }, deps)
      expect(postEvent).toHaveBeenCalledTimes(1)
      expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
      expect(result.auraAwarded).toBe(2)
      expect(result.outcome).toEqual(outcome)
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
      outcome: { kind: 'canceled' },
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

  it('manda "shared" y abre el menú de texto sin esperar al evento, con el texto completo', async () => {
    const event = deferred<ShareEventResult>()
    const { deps, postEvent, sendText } = makeLinkDeps({
      outcome: { kind: 'shared', target: null, withImage: false },
      shared: event.promise,
    })
    const run = runShareLink({ key: KEY, text: TEXT }, deps)
    await Promise.resolve()
    await Promise.resolve()
    expect(postEvent).toHaveBeenCalledWith(KEY, 'shared')
    expect(sendText).toHaveBeenCalledWith(TEXT)
    event.resolve({ auraAwarded: 2 })
    await expect(run).resolves.toEqual({
      outcome: { kind: 'shared', target: null, withImage: false },
      auraAwarded: 2,
      rejected: false,
    })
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

  it('cancelar y failed se devuelven tal cual, sin "shared_result"', async () => {
    for (const outcome of [{ kind: 'canceled' }, { kind: 'failed' }] as SendOutcome[]) {
      const { deps, postEvent } = makeLinkDeps({ outcome })
      const result = await runShareLink({ key: KEY, text: TEXT }, deps)
      expect(result.outcome).toEqual(outcome)
      expect(postEvent).toHaveBeenCalledTimes(1)
    }
  })
})
