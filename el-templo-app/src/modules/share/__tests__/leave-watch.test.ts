import { describe, it, expect, beforeEach, vi } from 'vitest'

// Escucha de «la app quedó detrás de otra» con el menú de compartir abierto. Lo que fija: solo en
// Android, solo `isActive: false` cuenta, `stop()` saca el listener (también si llega antes de que
// quede puesto) y un fallo al escuchar no rompe nada.

const env = vi.hoisted(() => ({ platform: 'android', addListenerFails: false }))
const spies = vi.hoisted(() => ({
  addListener: vi.fn(),
  remove: vi.fn(),
  handler: null as ((state: { isActive: boolean }) => void) | null,
  resolveHandle: null as (() => void) | null,
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => env.platform } }))
vi.mock('@capacitor/app', () => ({ App: { addListener: spies.addListener } }))
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}))

import { noLeaveWatch, watchAndroidLeave } from '../leave-watch'

async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve()
}

/** ¿La promesa ya se cumplió? */
async function settled(p: Promise<void>): Promise<boolean> {
  let done = false
  void p.then(() => {
    done = true
  })
  await flush()
  return done
}

beforeEach(() => {
  env.platform = 'android'
  env.addListenerFails = false
  spies.addListener.mockReset()
  spies.remove.mockReset()
  spies.handler = null
  spies.resolveHandle = null
  // Por defecto el listener queda puesto al toque; `deferHandle` lo demora a mano.
  spies.addListener.mockImplementation(
    (_event: string, handler: (state: { isActive: boolean }) => void) => {
      spies.handler = handler
      if (env.addListenerFails) return Promise.reject(new Error('sin plugin'))
      return Promise.resolve({ remove: spies.remove })
    },
  )
})

function deferHandle() {
  spies.addListener.mockImplementation(
    (_event: string, handler: (state: { isActive: boolean }) => void) => {
      spies.handler = handler
      return new Promise((resolve) => {
        spies.resolveHandle = () => resolve({ remove: spies.remove })
      })
    },
  )
}

describe('watchAndroidLeave', () => {
  it('en Android, la app detenida (isActive false) cumple `left`', async () => {
    const watch = watchAndroidLeave()
    expect(spies.addListener).toHaveBeenCalledWith('appStateChange', expect.any(Function))
    expect(await settled(watch.left)).toBe(false)
    spies.handler?.({ isActive: false })
    expect(await settled(watch.left)).toBe(true)
  })

  it('volver a la app (isActive true) no cuenta como salida', async () => {
    const watch = watchAndroidLeave()
    spies.handler?.({ isActive: true })
    expect(await settled(watch.left)).toBe(false)
  })

  it('`stop()` saca el listener, una sola vez aunque se llame dos', async () => {
    const watch = watchAndroidLeave()
    await flush()
    watch.stop()
    watch.stop()
    expect(spies.remove).toHaveBeenCalledTimes(1)
  })

  it('si `stop()` llega antes de que el listener quede puesto, lo saca cuando llega', async () => {
    deferHandle()
    const watch = watchAndroidLeave()
    watch.stop()
    expect(spies.remove).not.toHaveBeenCalled()
    spies.resolveHandle?.()
    await flush()
    expect(spies.remove).toHaveBeenCalledTimes(1)
  })

  it('en iPhone y en la web no escucha nada', async () => {
    for (const platform of ['ios', 'web']) {
      env.platform = platform
      const watch = watchAndroidLeave()
      expect(await settled(watch.left)).toBe(false)
      watch.stop()
    }
    expect(spies.addListener).not.toHaveBeenCalled()
  })

  it('si no se puede escuchar, no lanza y `left` no se cumple', async () => {
    env.addListenerFails = true
    const watch = watchAndroidLeave()
    expect(await settled(watch.left)).toBe(false)
    expect(() => watch.stop()).not.toThrow()
  })
})

describe('noLeaveWatch', () => {
  it('nunca avisa salida y `stop()` no hace nada', async () => {
    const watch = noLeaveWatch()
    expect(await settled(watch.left)).toBe(false)
    expect(() => watch.stop()).not.toThrow()
  })
})
