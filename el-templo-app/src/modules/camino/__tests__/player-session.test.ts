import { describe, it, expect, vi } from 'vitest'
import { caminoChapter } from '../camino-content'
import type { CaminoChapter } from '../camino-content'
import {
  CAMINO_HOME_ROUTE,
  createCaminoPlayerSession,
  resolveCaminoPlayerMount,
  type CaminoPlayerEventDraft,
  type CaminoPlayerSessionDeps,
} from '../player-session'

// Fase 228, plan 17. El controlador es puro: cada «fallar abierto» (F3 a F7, F10, F11) y la puerta A18 se
// prueban por su causa, con dependencias inyectadas y sin Vue.

const USER = 41

function makeDeps(over: Partial<CaminoPlayerSessionDeps> = {}) {
  const events: CaminoPlayerEventDraft[] = []
  const replace = vi.fn(() => Promise.resolve())
  const completeStepAwarded = vi.fn((): Promise<number | null> => Promise.resolve(1))
  const skipStep = vi.fn(() => Promise.resolve(true))
  const markSplashShown = vi.fn(() => Promise.resolve())
  const writeLocalMark = vi.fn()
  const hasLocalMark = vi.fn(() => false)
  const log = { warn: vi.fn(), error: vi.fn() }
  const deps: CaminoPlayerSessionDeps = {
    mode: 'splash',
    step: 1,
    userId: USER,
    store: { completeStepAwarded, skipStep, markSplashShown },
    track: (e) => {
      events.push(e)
    },
    replace,
    hasLocalMark,
    writeLocalMark,
    entryMode: 'nuevo',
    splashPending: true,
    log,
    ...over,
  }
  return {
    deps,
    events,
    replace,
    completeStepAwarded,
    skipStep,
    markSplashShown,
    writeLocalMark,
    hasLocalMark,
    log,
  }
}

const kindsOf = (events: CaminoPlayerEventDraft[]): string[] => events.map((e) => e.event)

describe('resolveCaminoPlayerMount', () => {
  const chapter = caminoChapter

  it('camino-splash monta el capítulo I en modo splash', () => {
    expect(
      resolveCaminoPlayerMount({ routeName: 'camino-splash', stepParam: undefined, chapter }),
    ).toEqual({ ok: true, mode: 'splash', step: 1 })
  })

  it('camino-splash ignora el parámetro: siempre el capítulo I', () => {
    expect(
      resolveCaminoPlayerMount({ routeName: 'camino-splash', stepParam: '5', chapter }),
    ).toEqual({ ok: true, mode: 'splash', step: 1 })
  })

  it.each(['1', '2', '3', '4', '5', '6', '7'])('camino-ping-pong con step %s', (step) => {
    expect(
      resolveCaminoPlayerMount({ routeName: 'camino-ping-pong', stepParam: step, chapter }),
    ).toEqual({ ok: true, mode: 'pingpong', step: Number(step) })
  })

  it('acepta el parámetro como lista (Vue Router) y como número', () => {
    expect(
      resolveCaminoPlayerMount({ routeName: 'camino-ping-pong', stepParam: ['3'], chapter }),
    ).toEqual({ ok: true, mode: 'pingpong', step: 3 })
    expect(
      resolveCaminoPlayerMount({ routeName: 'camino-ping-pong', stepParam: 4, chapter }),
    ).toEqual({ ok: true, mode: 'pingpong', step: 4 })
  })

  it.each([
    ['0', null],
    ['8', null],
    ['x', null],
    ['', null],
    ['12', null],
    ['3.5', null],
    ['-1', null],
    [undefined, null],
    [null, null],
    [{}, null],
    [[], null],
    [0, null],
    [8, null],
  ])('F3: step %j fuera de 1 a 7 es content_missing', (stepParam, step) => {
    expect(resolveCaminoPlayerMount({ routeName: 'camino-ping-pong', stepParam, chapter })).toEqual(
      {
        ok: false,
        errorCode: 'content_missing',
        step,
      },
    )
  })

  it('F3: capítulo que no existe es content_missing con el paso pedido', () => {
    expect(
      resolveCaminoPlayerMount({
        routeName: 'camino-ping-pong',
        stepParam: '3',
        chapter: () => null,
      }),
    ).toEqual({ ok: false, errorCode: 'content_missing', step: 3 })
  })

  it('F3: capítulo sin pantallas es content_missing', () => {
    const empty: CaminoChapter = { ...(caminoChapter(2) as CaminoChapter), screens: [] }
    expect(
      resolveCaminoPlayerMount({
        routeName: 'camino-ping-pong',
        stepParam: '2',
        chapter: () => empty,
      }),
    ).toEqual({ ok: false, errorCode: 'content_missing', step: 2 })
  })

  it('F3: si el contenido lanza, no se propaga', () => {
    expect(
      resolveCaminoPlayerMount({
        routeName: 'camino-splash',
        stepParam: undefined,
        chapter: () => {
          throw new Error('boom')
        },
      }),
    ).toEqual({ ok: false, errorCode: 'content_missing', step: null })
  })

  it.each(['camino-dev', 'metodo-capitulo', 'mi-templo', null, undefined])(
    'otras rutas (%s) no son del splash ni del ping pong',
    (routeName) => {
      expect(resolveCaminoPlayerMount({ routeName, stepParam: '1', chapter })).toEqual({
        ok: false,
        errorCode: 'content_missing',
        step: null,
      })
    },
  )
})

describe('createCaminoPlayerSession: arranque del splash', () => {
  it('REQ-03: sin marca escribe la marca local ANTES de devolver show y avisa al servidor sin esperar', () => {
    const t = makeDeps()
    const order: string[] = []
    t.writeLocalMark.mockImplementation(() => order.push('marca'))
    t.markSplashShown.mockImplementation(() => {
      order.push('servidor')
      return new Promise<void>(() => undefined)
    })
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('show')
    expect(order).toEqual(['marca', 'servidor'])
    expect(t.writeLocalMark).toHaveBeenCalledWith(USER)
    expect(t.replace).not.toHaveBeenCalled()
  })

  it('F11: con la marca local ya escrita sale a Mi Templo sin splash', () => {
    const t = makeDeps()
    t.hasLocalMark.mockReturnValue(true)
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('exit')
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledWith(CAMINO_HOME_ROUTE)
    expect(t.markSplashShown).not.toHaveBeenCalled()
    expect(t.writeLocalMark).not.toHaveBeenCalled()
    expect(kindsOf(t.events)).toEqual([])
  })

  it('F11: después de salir por la marca, shown y el resto no hacen nada', () => {
    const t = makeDeps()
    t.hasLocalMark.mockReturnValue(true)
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.shown(1)
    session.answer(1, 'x', true)
    session.skip(1)
    session.finish()
    expect(t.events).toEqual([])
    expect(t.skipStep).not.toHaveBeenCalled()
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('REQ-03: el splash se ofrece UNA vez: el segundo montaje (marca ya escrita) sale', () => {
    let stored = false
    const t = makeDeps({
      hasLocalMark: () => stored,
      writeLocalMark: () => {
        stored = true
      },
    })
    expect(createCaminoPlayerSession(t.deps).start()).toBe('show')
    const second = makeDeps({ hasLocalMark: () => stored })
    expect(createCaminoPlayerSession(second.deps).start()).toBe('exit')
    expect(second.markSplashShown).not.toHaveBeenCalled()
  })

  it('REQ-03: si localStorage falla (la marca nunca queda) igual hay una sola salida y sin bucle', () => {
    const t = makeDeps({ writeLocalMark: () => undefined, hasLocalMark: () => false })
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('show')
    session.skip(1)
    session.skip(1)
    session.finish()
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('F5: markSplashShown rechaza y el splash igual se muestra', async () => {
    const t = makeDeps()
    t.markSplashShown.mockRejectedValue(new Error('red caída'))
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('show')
    await Promise.resolve()
    await Promise.resolve()
    expect(t.replace).not.toHaveBeenCalled()
    expect(t.log.warn).toHaveBeenCalledTimes(1)
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('F5: markSplashShown lanza síncrono: sale a Mi Templo con un evento error (la marca ya está escrita)', () => {
    const t = makeDeps()
    t.markSplashShown.mockImplementation(() => {
      throw new Error('boom')
    })
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('exit')
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.events).toEqual([{ event: 'error', errorCode: 'handler', step: 1 }])
  })

  it('F4: si escribir la marca lanza, no propaga: Mi Templo y evento error', () => {
    const t = makeDeps()
    t.writeLocalMark.mockImplementation(() => {
      throw new Error('storage')
    })
    expect(createCaminoPlayerSession(t.deps).start()).toBe('exit')
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.markSplashShown).not.toHaveBeenCalled()
  })

  it('F4: si leer la marca lanza, no propaga', () => {
    const t = makeDeps()
    t.hasLocalMark.mockImplementation(() => {
      throw new Error('storage')
    })
    expect(createCaminoPlayerSession(t.deps).start()).toBe('exit')
    expect(t.replace).toHaveBeenCalledTimes(1)
  })
})

describe('A18: /bienvenida abierta a mano', () => {
  it.each([
    ['viejo', true],
    ['desconocido', true],
    ['nuevo', false],
    ['viejo', false],
    ['desconocido', false],
  ] as const)(
    'modo %s con splashPending %s sale a Mi Templo sin escribir nada',
    (entryMode, splashPending) => {
      const t = makeDeps({ entryMode, splashPending })
      const session = createCaminoPlayerSession(t.deps)
      expect(session.start()).toBe('exit')
      expect(t.replace).toHaveBeenCalledTimes(1)
      expect(t.replace).toHaveBeenCalledWith(CAMINO_HOME_ROUTE)
      expect(t.markSplashShown).not.toHaveBeenCalled()
      expect(t.writeLocalMark).not.toHaveBeenCalled()
      expect(t.events).toEqual([])
      session.shown(1)
      expect(t.events).toEqual([])
    },
  )

  it('nuevo con splashPending true y sin marca sí lo muestra', () => {
    const t = makeDeps({ entryMode: 'nuevo', splashPending: true })
    expect(createCaminoPlayerSession(t.deps).start()).toBe('show')
  })

  it('en ping pong estos dos campos no cuentan', () => {
    const t = makeDeps({ mode: 'pingpong', step: 3, entryMode: 'viejo', splashPending: false })
    expect(createCaminoPlayerSession(t.deps).start()).toBe('show')
    expect(t.replace).not.toHaveBeenCalled()
    // El ping pong no toca la marca del splash ni el aviso de splash al servidor.
    expect(t.writeLocalMark).not.toHaveBeenCalled()
    expect(t.markSplashShown).not.toHaveBeenCalled()
    expect(t.hasLocalMark).not.toHaveBeenCalled()
  })
})

describe('F3: contenido que falta', () => {
  it('capítulo inexistente: Mi Templo y evento error content_missing con el paso', () => {
    const t = makeDeps({ mode: 'pingpong', step: 5 })
    const session = createCaminoPlayerSession(t.deps)
    session.fail('content_missing')
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledWith({ name: 'mi-templo' })
    expect(t.events).toEqual([{ event: 'error', step: 5, errorCode: 'content_missing' }])
    expect(t.log.warn).toHaveBeenCalledTimes(1)
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('paso inválido (0): el evento omite el paso en vez de tumbar el lote de la API', () => {
    const t = makeDeps({ mode: 'pingpong', step: 0 })
    createCaminoPlayerSession(t.deps).fail('content_missing')
    expect(t.events).toEqual([{ event: 'error', errorCode: 'content_missing' }])
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('en el splash el evento va con el paso 1', () => {
    const t = makeDeps()
    createCaminoPlayerSession(t.deps).fail('content_missing')
    expect(t.events).toEqual([{ event: 'error', step: 1, errorCode: 'content_missing' }])
  })
})

describe('F4: excepciones al dibujar o en un manejador', () => {
  it('excepción de render: un evento error render, log.error una vez y Mi Templo', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.fail('render', new Error('x'), 3)
    expect(t.events).toEqual([{ event: 'error', errorCode: 'render', step: 1, screen: 3 }])
    expect(t.log.error).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledWith(CAMINO_HOME_ROUTE)
  })

  it('un segundo fail no repite evento, log ni navegación', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.fail('render', new Error('a'))
    session.fail('render', new Error('b'))
    session.fail('handler', new Error('c'))
    expect(t.events).toHaveLength(1)
    expect(t.log.error).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('un fail después de una salida normal (Saltear) no vuelve a navegar', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(2)
    session.fail('render', new Error('tarde'))
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(kindsOf(t.events)).toEqual(['skipped'])
  })

  it('la pantalla fuera de rango no va en el evento', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.fail('render', new Error('x'), 99)
    expect(t.events).toEqual([{ event: 'error', errorCode: 'render', step: 1 }])
  })

  it('manejador que lanza: skipStep lanza síncrono → fail handler, Mi Templo, nunca propaga', () => {
    const t = makeDeps()
    t.skipStep.mockImplementation(() => {
      throw new Error('store roto')
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.skip(2)).not.toThrow()
    expect(kindsOf(t.events)).toEqual(['skipped', 'error'])
    expect(t.events[1]).toEqual({ event: 'error', errorCode: 'handler', step: 1, screen: 2 })
    expect(t.log.error).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('manejador que lanza: completeStepAwarded lanza síncrono al entrar al cierre → fail handler', () => {
    const t = makeDeps({ mode: 'pingpong', step: 2 })
    t.completeStepAwarded.mockImplementation(() => {
      throw new Error('store roto')
    })
    const session = createCaminoPlayerSession(t.deps)
    expect(() => session.enterScreen('cierre', {})).not.toThrow()
    expect(t.events).toEqual([{ event: 'error', errorCode: 'handler', step: 2 }])
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('un log que lanza tampoco deja al alumno en la pantalla: fail sale igual', () => {
    const t = makeDeps()
    t.log.error.mockImplementation(() => {
      throw new Error('log roto')
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.fail('render', new Error('x'))).not.toThrow()
    expect(t.replace).toHaveBeenCalledTimes(1)
  })
})

describe('F6: «Saltear» y el cierre no esperan a la API', () => {
  it('skipStep rechaza: Saltear navega igual y enseguida', async () => {
    const t = makeDeps()
    t.skipStep.mockRejectedValue(new Error('500'))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(2)
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.skipStep).toHaveBeenCalledWith(1)
    await Promise.resolve()
    await Promise.resolve()
    expect(t.log.warn).toHaveBeenCalled()
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('skipStep resuelve false: Saltear navega igual', () => {
    const t = makeDeps()
    t.skipStep.mockResolvedValue(false)
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(2)
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('skipStep nunca responde (red colgada): Saltear navega sin esperar', () => {
    const t = makeDeps()
    t.skipStep.mockImplementation(() => new Promise<boolean>(() => undefined))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(4)
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(t.events.map((e) => e.event)).toEqual(['skipped'])
    expect(t.events[0]).toEqual({ event: 'skipped', screen: 4, step: 1 })
  })

  it('completeStepAwarded rechaza: al entrar al cierre sigue sin lanzar ni navegar', async () => {
    const t = makeDeps({ mode: 'pingpong', step: 3 })
    t.completeStepAwarded.mockRejectedValue(new Error('500'))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.enterScreen('cierre', { painPoint: 'fuerza' as never })).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()
    expect(t.replace).not.toHaveBeenCalled()
    expect(t.log.warn).toHaveBeenCalled()
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('completeStepAwarded se llama UNA vez aunque se reentre al cierre', () => {
    const t = makeDeps({ mode: 'pingpong', step: 3 })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', { goal: 'fuerza' })
    session.enterScreen('cierre', { goal: 'fuerza' })
    session.enterScreen('cierre', {})
    expect(t.completeStepAwarded).toHaveBeenCalledTimes(1)
    expect(t.completeStepAwarded).toHaveBeenCalledWith(3, { goal: 'fuerza' })
  })

  it('las pantallas que no son cierre no completan el capítulo', () => {
    const t = makeDeps({ mode: 'pingpong', step: 3 })
    const session = createCaminoPlayerSession(t.deps)
    for (const kind of [
      'apertura',
      'bienvenida',
      'lamina',
      'pregunta',
      'objetivo',
      'dolor',
    ] as const) {
      session.enterScreen(kind, {})
    }
    expect(t.completeStepAwarded).not.toHaveBeenCalled()
  })

  it('Saltear después de completar el capítulo no lo cuenta como salteado', () => {
    const t = makeDeps({ mode: 'pingpong', step: 3 })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    session.skip(7)
    expect(t.skipStep).not.toHaveBeenCalled()
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('el cierre (finish) navega aunque completeStepAwarded nunca responda', () => {
    const t = makeDeps({ mode: 'pingpong', step: 3 })
    t.completeStepAwarded.mockImplementation(() => new Promise<number | null>(() => undefined))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    session.finish()
    expect(t.replace).toHaveBeenCalledTimes(1)
    expect(kindsOf(t.events)).toEqual(['completed'])
  })
})

describe('F7: la cola de eventos no frena nada', () => {
  it('track lanza en shown: no propaga y no saca al alumno', () => {
    const t = makeDeps({
      track: () => {
        throw new Error('cola rota')
      },
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.shown(1)).not.toThrow()
    expect(t.replace).not.toHaveBeenCalled()
    expect(t.log.warn).toHaveBeenCalled()
  })

  it('track lanza en answer: el avance sigue (no se trata como falla de pantalla)', () => {
    const t = makeDeps({
      track: () => {
        throw new Error('cola rota')
      },
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.answer(4, 'Ágora', true)).not.toThrow()
    expect(t.replace).not.toHaveBeenCalled()
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('track lanza en Saltear y en el cierre: igual se navega y se llama al store', () => {
    const t = makeDeps({
      track: () => {
        throw new Error('cola rota')
      },
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(2)
    expect(t.skipStep).toHaveBeenCalledTimes(1)
    expect(t.replace).toHaveBeenCalledTimes(1)

    const p = makeDeps({
      mode: 'pingpong',
      step: 2,
      track: () => {
        throw new Error('cola rota')
      },
    })
    const ping = createCaminoPlayerSession(p.deps)
    ping.enterScreen('cierre', {})
    ping.finish()
    expect(p.completeStepAwarded).toHaveBeenCalledTimes(1)
    expect(p.replace).toHaveBeenCalledTimes(1)
  })

  it('track lanza dentro de fail: igual se navega a Mi Templo', () => {
    const t = makeDeps({
      track: () => {
        throw new Error('cola rota')
      },
    })
    const session = createCaminoPlayerSession(t.deps)
    session.fail('render', new Error('x'))
    expect(t.replace).toHaveBeenCalledTimes(1)
  })
})

describe('F10: router.replace', () => {
  it('rechaza: se anota con log.warn y no se propaga', async () => {
    const t = makeDeps()
    t.replace.mockRejectedValue(new Error('chunk'))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.skip(1)).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()
    expect(t.log.warn).toHaveBeenCalledWith('No se pudo salir a Mi Templo', { error: 'chunk' })
    expect(t.log.error).not.toHaveBeenCalled()
  })

  it('lanza síncrono: se anota y no se propaga', () => {
    const t = makeDeps()
    t.replace.mockImplementation(() => {
      throw new Error('sync')
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.finish()).not.toThrow()
    expect(t.log.warn).toHaveBeenCalled()
  })

  it('es siempre replace a Mi Templo: nunca otra ruta', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(1)
    expect(t.replace.mock.calls).toEqual([[{ name: 'mi-templo' }]])
  })
})

describe('registro por pantalla y cierre (REQ-02)', () => {
  it('shown, answered y completed llevan paso y pantalla, sin datos personales', () => {
    const t = makeDeps({ mode: 'pingpong', step: 4 })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.shown(2)
    session.answer(5, 'Escaneo el QR de la entrada', false)
    session.answer(6, 'fuerza', null)
    session.finish()
    expect(t.events).toEqual([
      { event: 'shown', screen: 2, step: 4 },
      {
        event: 'answered',
        screen: 5,
        step: 4,
        choice: 'Escaneo el QR de la entrada',
        correct: false,
      },
      { event: 'answered', screen: 6, step: 4, choice: 'fuerza' },
      { event: 'completed', step: 4 },
    ])
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('la opción elegida se corta a 60 caracteres (el máximo de la API)', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.answer(4, 'x'.repeat(200), true)
    expect(t.events[0]?.choice).toHaveLength(60)
  })

  it('Saltear registra skipped y avisa al servidor con el paso', () => {
    const t = makeDeps({ mode: 'pingpong', step: 6 })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.skip(3)
    expect(t.events).toEqual([{ event: 'skipped', screen: 3, step: 6 }])
    expect(t.skipStep).toHaveBeenCalledWith(6)
  })

  it('después de salir ya no se registra nada más', () => {
    const t = makeDeps()
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.finish()
    session.shown(1)
    session.answer(1, 'x', true)
    session.skip(1)
    expect(kindsOf(t.events)).toEqual(['completed'])
    expect(t.skipStep).not.toHaveBeenCalled()
  })
})

describe('los modos metodo y dev no escriben (outline §5)', () => {
  it.each(['metodo', 'dev'] as const)('%s: ningún evento ni llamada al store ni marca', (mode) => {
    const t = makeDeps({ mode, step: 2 })
    const session = createCaminoPlayerSession(t.deps)
    expect(session.start()).toBe('show')
    session.shown(1)
    session.answer(4, 'Ágora', true)
    session.enterScreen('cierre', {})
    session.skip(2)
    session.finish()
    expect(t.events).toEqual([])
    expect(t.completeStepAwarded).not.toHaveBeenCalled()
    expect(t.skipStep).not.toHaveBeenCalled()
    expect(t.markSplashShown).not.toHaveBeenCalled()
    expect(t.writeLocalMark).not.toHaveBeenCalled()
    expect(t.hasLocalMark).not.toHaveBeenCalled()
    expect(t.replace).not.toHaveBeenCalled()
  })

  it.each(['metodo', 'dev'] as const)(
    '%s: una falla igual lleva al alumno a Mi Templo, sin evento',
    (mode) => {
      const t = makeDeps({ mode })
      createCaminoPlayerSession(t.deps).fail('render', new Error('x'))
      expect(t.events).toEqual([])
      expect(t.replace).toHaveBeenCalledTimes(1)
    },
  )
})

// Fase 228, plan 30: la moneda del cierre sale de lo que el servidor acreditó DE VERDAD en el pedido de completar.
// El controlador solo avisa (`onAwarded`) cuando llega un número válido; en cualquier otro caso nunca avisa y el cierre
// se queda sin moneda, sin frenar ni trabar nada.
describe('la moneda del cierre: onAwarded (plan 30)', () => {
  /** Deja correr las promesas ya resueltas. */
  async function flush(): Promise<void> {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }

  it.each([1, 6, 0])('avisa con lo que acreditó el servidor (%i)', async (amount) => {
    const onAwarded = vi.fn()
    const t = makeDeps({ mode: 'pingpong', step: 2, onAwarded })
    t.completeStepAwarded.mockResolvedValue(amount)
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    await flush()
    expect(onAwarded).toHaveBeenCalledTimes(1)
    expect(onAwarded).toHaveBeenCalledWith(amount)
  })

  it('monto desconocido (la respuesta falló o no trae un número): nunca avisa', async () => {
    const onAwarded = vi.fn()
    const t = makeDeps({ mode: 'pingpong', step: 2, onAwarded })
    t.completeStepAwarded.mockResolvedValue(null)
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    await flush()
    expect(onAwarded).not.toHaveBeenCalled()
    expect(t.replace).not.toHaveBeenCalled()
  })

  it('la respuesta rechaza: nunca avisa, no navega ni lanza', async () => {
    const onAwarded = vi.fn()
    const t = makeDeps({ mode: 'pingpong', step: 2, onAwarded })
    t.completeStepAwarded.mockRejectedValue(new Error('500'))
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.enterScreen('cierre', {})).not.toThrow()
    await flush()
    expect(onAwarded).not.toHaveBeenCalled()
    expect(t.replace).not.toHaveBeenCalled()
  })

  it('la respuesta tarda: el alumno sale igual y, si llega después de salir, no avisa', async () => {
    const onAwarded = vi.fn()
    const t = makeDeps({ mode: 'pingpong', step: 2, onAwarded })
    let resolve: (n: number | null) => void = () => undefined
    t.completeStepAwarded.mockImplementation(
      () =>
        new Promise<number | null>((r) => {
          resolve = r
        }),
    )
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    session.finish()
    expect(t.replace).toHaveBeenCalledTimes(1)
    resolve(6)
    await flush()
    expect(onAwarded).not.toHaveBeenCalled()
  })

  it('un onAwarded que lanza no frena nada: se anota y el alumno sigue', async () => {
    const t = makeDeps({
      mode: 'pingpong',
      step: 2,
      onAwarded: () => {
        throw new Error('vista rota')
      },
    })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    expect(() => session.enterScreen('cierre', {})).not.toThrow()
    await flush()
    expect(t.log.warn).toHaveBeenCalled()
    expect(t.log.error).not.toHaveBeenCalled()
    expect(t.replace).not.toHaveBeenCalled()
    session.finish()
    expect(t.replace).toHaveBeenCalledTimes(1)
  })

  it('sin onAwarded (modo desarrollo) completar no falla', async () => {
    const t = makeDeps({ mode: 'pingpong', step: 2 })
    const session = createCaminoPlayerSession(t.deps)
    session.start()
    session.enterScreen('cierre', {})
    await flush()
    expect(t.completeStepAwarded).toHaveBeenCalledTimes(1)
  })

  it('en El método y en desarrollo no se completa ni se avisa: sin moneda', async () => {
    for (const mode of ['metodo', 'dev'] as const) {
      const onAwarded = vi.fn()
      const t = makeDeps({ mode, step: 2, onAwarded })
      const session = createCaminoPlayerSession(t.deps)
      session.enterScreen('cierre', {})
      await flush()
      expect(t.completeStepAwarded).not.toHaveBeenCalled()
      expect(onAwarded).not.toHaveBeenCalled()
    }
  })
})
