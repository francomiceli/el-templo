import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePieceSlides } from '../usePieceSlides'
import type { SlideId } from '../usePieceSlides'

// Fase 232, plan 03 (D-02): las piezas para deslizar. El armado se inyecta y se termina a mano, para
// probar el orden, lo que llega tarde y que cada URL se suelte una sola vez.

const logged = vi.hoisted(() => vi.fn())
vi.mock('src/utils/logger', () => ({
  createLogger: () => ({ debug: logged, info: logged, warn: logged, error: logged }),
}))

interface Job {
  id: SlideId
  blob: Blob
  done: boolean
  finish: () => Promise<void>
  break: (err?: unknown) => Promise<void>
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

const jobs: Job[] = []
const urls = new Map<string, Blob>()
const revoked: string[] = []
let serial = 0

function compose(id: SlideId): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const blob = new Blob([`${id}-${jobs.length}`])
    const job: Job = {
      id,
      blob,
      done: false,
      finish: async () => {
        job.done = true
        resolve(blob)
        await settle()
      },
      break: async (err: unknown = new Error('sin lienzo')) => {
        job.done = true
        reject(err)
        await settle()
      },
    }
    jobs.push(job)
  })
}

function make() {
  return usePieceSlides({
    compose,
    createUrl: (blob) => {
      serial += 1
      const url = `blob:${serial}`
      urls.set(url, blob)
      return url
    },
    revokeUrl: (url) => {
      revoked.push(url)
    },
  })
}

const asked = () => jobs.map((job) => job.id)

/** El armado en curso: siempre tiene que haber uno solo. */
function pending(): Job {
  const open = jobs.filter((job) => !job.done)
  expect(open).toHaveLength(1)
  return open[0] as Job
}

/** Termina todo lo que se vaya pidiendo. */
async function finishAll(): Promise<void> {
  await settle()
  for (let guard = 0; jobs.some((job) => !job.done); guard++) {
    expect(guard).toBeLessThan(30)
    await pending().finish()
  }
}

/** Todo armado, con la actual en `first`. */
async function ready(first: 'anillas' | 'barra' | 'templo' = 'anillas') {
  const slides = make()
  void slides.start(first)
  await finishAll()
  return slides
}

beforeEach(() => {
  jobs.length = 0
  urls.clear()
  revoked.length = 0
  serial = 0
  logged.mockReset()
})

describe('usePieceSlides: qué piezas hay', () => {
  it('sin foto ni video son los tres fondos', () => {
    const slides = make()
    expect(slides.slides.value).toEqual(['anillas', 'barra', 'templo'])
    expect(slides.current.value).toBe('anillas')
    expect(slides.index.value).toBe(0)
  })

  it('con foto o video va primero y pasa a ser la actual; al sacarla vuelve al último fondo', async () => {
    const slides = await ready()
    slides.show('templo')
    slides.setOwn(true)
    expect(slides.slides.value).toEqual(['own', 'anillas', 'barra', 'templo'])
    expect(slides.current.value).toBe('own')
    expect(slides.index.value).toBe(0)
    slides.setOwn(false)
    expect(slides.slides.value).toEqual(['anillas', 'barra', 'templo'])
    expect(slides.current.value).toBe('templo')
  })

  it('elegir otra foto con un fondo a la vista vuelve a la propia', async () => {
    const slides = await ready()
    slides.setOwn(true)
    slides.show('barra')
    slides.setOwn(true)
    expect(slides.current.value).toBe('own')
    expect(slides.slides.value).toHaveLength(4)
  })

  it('sacar la propia estando en un fondo no cambia de fondo, y sin ella no hace nada', async () => {
    const slides = await ready()
    slides.setOwn(true)
    slides.show('barra')
    slides.setOwn(false)
    expect(slides.current.value).toBe('barra')
    slides.setOwn(false)
    expect(slides.current.value).toBe('barra')
    expect(revoked).toEqual([])
  })
})

describe('usePieceSlides: el orden de armado', () => {
  it('start arma primero la actual y después las vecinas, de a una', async () => {
    const slides = make()
    void slides.start('barra')
    expect(slides.current.value).toBe('barra')
    expect(slides.composing.value).toBe(true)
    await settle()
    expect(asked()).toEqual(['barra'])
    await pending().finish()
    expect(slides.composing.value).toBe(false)
    expect(asked()).toEqual(['barra', 'anillas'])
    await pending().finish()
    expect(asked()).toEqual(['barra', 'anillas', 'templo'])
    await pending().finish()
    expect(jobs).toHaveLength(3)
    expect(slides.blob.value).toBe(jobs[0]?.blob)
  })

  it('pasar a una que no está armada la pone primera en la fila', async () => {
    const slides = make()
    void slides.start('anillas')
    await settle()
    expect(slides.show('templo')).toBe(true)
    expect(slides.composing.value).toBe(true)
    expect(slides.blob.value).toBeNull()
    await pending().finish()
    expect(asked()).toEqual(['anillas', 'templo'])
    await pending().finish()
    expect(slides.composing.value).toBe(false)
    expect(asked()).toEqual(['anillas', 'templo', 'barra'])
    // La que falta ya no es la actual.
    expect(slides.composing.value).toBe(false)
  })

  it('antes de start no arma nada', async () => {
    const slides = make()
    slides.setOwn(true)
    await slides.refresh()
    slides.show('barra')
    await settle()
    expect(jobs).toHaveLength(0)
  })

  it('con la foto puesta antes de start, la propia sigue siendo la actual y se arma primero', async () => {
    const slides = make()
    slides.setOwn(true)
    void slides.start('templo')
    expect(slides.current.value).toBe('own')
    await finishAll()
    expect(asked()).toEqual(['own', 'anillas', 'barra', 'templo'])
    slides.setOwn(false)
    expect(slides.current.value).toBe('templo')
  })

  it('un segundo start no cambia la actual ni vuelve a armar', async () => {
    const slides = await ready('barra')
    await slides.start('templo')
    expect(slides.current.value).toBe('barra')
    expect(jobs).toHaveLength(3)
  })

  it('las promesas de start y refresh resuelven cuando no queda nada por armar', async () => {
    const slides = make()
    const done = vi.fn()
    void slides.start('anillas').then(done)
    await settle()
    await pending().finish()
    expect(done).not.toHaveBeenCalled()
    await finishAll()
    expect(done).toHaveBeenCalledTimes(1)
  })
})

describe('usePieceSlides: moverse', () => {
  it('step no da la vuelta en las puntas', async () => {
    const slides = await ready()
    expect(slides.step(-1)).toBe(false)
    expect(slides.current.value).toBe('anillas')
    expect(slides.step(1)).toBe(true)
    expect(slides.step(1)).toBe(true)
    expect(slides.current.value).toBe('templo')
    expect(slides.index.value).toBe(2)
    expect(slides.step(1)).toBe(false)
    expect(slides.current.value).toBe('templo')
  })

  it('show de la actual o de una que no está no hace nada', async () => {
    const slides = await ready()
    expect(slides.show('anillas')).toBe(false)
    expect(slides.show('own')).toBe(false)
    expect(slides.current.value).toBe('anillas')
    expect(jobs).toHaveLength(3)
  })

  it('cada una ya armada se ve al pasar, sin volver a armar', async () => {
    const slides = await ready()
    slides.step(1)
    expect(slides.blob.value).toBe(urls.get(slides.urlOf('barra') as string))
    expect(slides.composing.value).toBe(false)
    await settle()
    expect(jobs).toHaveLength(3)
  })
})

describe('usePieceSlides: rearmar', () => {
  it('refresh deja ver la vieja pero no deja compartirla hasta que llega la nueva', async () => {
    const slides = await ready()
    const old = slides.urlOf('anillas')
    void slides.refresh()
    expect(slides.urlOf('anillas')).toBe(old)
    expect(slides.blob.value).toBeNull()
    expect(slides.composing.value).toBe(true)
    // Ninguna de las otras se puede compartir tampoco.
    slides.show('barra')
    expect(slides.urlOf('barra')).not.toBeNull()
    expect(slides.blob.value).toBeNull()
    slides.show('anillas')
    await settle()
    const job = pending()
    expect(job.id).toBe('anillas')
    await job.finish()
    expect(slides.urlOf('anillas')).not.toBe(old)
    expect(slides.blob.value).toBe(job.blob)
    expect(revoked).toEqual([old])
  })

  it("refresh(['own']) no rearma los fondos", async () => {
    const slides = await ready()
    slides.setOwn(true)
    await finishAll()
    jobs.length = 0
    void slides.refresh(['own'])
    await finishAll()
    expect(asked()).toEqual(['own'])
    slides.show('barra')
    expect(slides.blob.value).not.toBeNull()
  })

  it('setOwn y refresh en el mismo paso arman la propia una sola vez', async () => {
    const slides = await ready()
    jobs.length = 0
    slides.setOwn(true)
    void slides.refresh(['own'])
    await finishAll()
    expect(asked()).toEqual(['own'])
  })

  it("refresh(['own']) sin foto no arma nada", async () => {
    const slides = await ready()
    jobs.length = 0
    await slides.refresh(['own'])
    expect(jobs).toHaveLength(0)
  })

  it('un armado viejo que termina después de refresh se descarta', async () => {
    const slides = make()
    void slides.start('anillas')
    await settle()
    const old = pending()
    void slides.refresh()
    await old.finish()
    expect(slides.urlOf('anillas')).toBeNull()
    expect(slides.blob.value).toBeNull()
    expect(slides.composing.value).toBe(true)
    expect(urls.size).toBe(0)
    const fresh = pending()
    expect(fresh.id).toBe('anillas')
    await fresh.finish()
    expect(slides.blob.value).toBe(fresh.blob)
  })

  it('la propia de una foto ya sacada no vuelve a aparecer con la foto nueva', async () => {
    const slides = await ready()
    slides.setOwn(true)
    await settle()
    const old = pending()
    slides.setOwn(false)
    slides.setOwn(true)
    await old.finish()
    expect(slides.urlOf('own')).toBeNull()
    expect(slides.blob.value).toBeNull()
    const fresh = pending()
    await fresh.finish()
    expect(slides.blob.value).toBe(fresh.blob)
  })

  it('sacar la propia suelta su URL, y lo que llegue después se descarta', async () => {
    const slides = await ready()
    slides.setOwn(true)
    await finishAll()
    const own = slides.urlOf('own')
    void slides.refresh(['own'])
    await settle()
    const late = pending()
    slides.setOwn(false)
    expect(revoked).toEqual([own])
    expect(slides.urlOf('own')).toBeNull()
    await late.finish()
    expect(slides.urlOf('own')).toBeNull()
    expect(revoked).toEqual([own])
    expect(jobs.every((job) => job.done)).toBe(true)
  })
})

describe('usePieceSlides: fallas', () => {
  it('marca solo esa pieza, sigue con las otras y se reintenta con refresh', async () => {
    const slides = make()
    void slides.start('anillas')
    await settle()
    await pending().break()
    expect(slides.failed.value).toBe(true)
    expect(slides.composing.value).toBe(false)
    expect(slides.blob.value).toBeNull()
    await finishAll()
    // No se reintenta sola.
    expect(asked()).toEqual(['anillas', 'barra', 'templo'])
    slides.show('barra')
    expect(slides.failed.value).toBe(false)
    expect(slides.blob.value).not.toBeNull()
    slides.show('anillas')
    expect(slides.failed.value).toBe(true)
    void slides.refresh([slides.current.value])
    expect(slides.failed.value).toBe(false)
    expect(slides.composing.value).toBe(true)
    await finishAll()
    expect(asked()).toEqual(['anillas', 'barra', 'templo', 'anillas'])
    expect(slides.blob.value).not.toBeNull()
  })

  it('si falla el rearmado, la imagen vieja ya no se muestra ni se puede compartir', async () => {
    const slides = await ready()
    const old = slides.urlOf('anillas')
    void slides.refresh(['anillas'])
    await settle()
    await pending().break()
    expect(slides.failed.value).toBe(true)
    expect(slides.urlOf('anillas')).toBeNull()
    expect(slides.blob.value).toBeNull()
    expect(revoked).toEqual([old])
  })

  it('la falla de un armado viejo no marca nada', async () => {
    const slides = make()
    void slides.start('anillas')
    await settle()
    const old = pending()
    void slides.refresh()
    await old.break()
    expect(slides.failed.value).toBe(false)
    expect(slides.composing.value).toBe(true)
    expect(logged).not.toHaveBeenCalled()
  })

  it('un armado que tira en seco también queda como falla', async () => {
    const slides = usePieceSlides({
      compose: () => {
        throw new Error('sin contexto')
      },
      createUrl: () => 'blob:x',
      revokeUrl: () => undefined,
    })
    await expect(slides.start('anillas')).resolves.toBeUndefined()
    expect(slides.failed.value).toBe(true)
  })

  it('el log nunca lleva el texto del error: puede traer parte de la foto', async () => {
    const slides = make()
    void slides.start('anillas')
    await settle()
    await pending().break(new Error('No se pudo cargar la imagen: data:image/jpeg;base64,SECRETO'))
    expect(logged).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/SECRETO|base64/)
    expect(slides.failed.value).toBe(true)
  })
})

describe('usePieceSlides: cleanup', () => {
  it('suelta todas las URL y después no escribe ni arma nada', async () => {
    const slides = await ready()
    void slides.refresh()
    await settle()
    const late = pending()
    slides.cleanup()
    expect([...revoked].sort()).toEqual([...urls.keys()].sort())
    const before = { made: urls.size, asked: jobs.length }
    await late.finish()
    slides.setOwn(true)
    await slides.refresh()
    await slides.start('barra')
    expect(slides.show('barra')).toBe(false)
    expect(slides.step(1)).toBe(false)
    await settle()
    expect(urls.size).toBe(before.made)
    expect(jobs).toHaveLength(before.asked)
    for (const id of ['own', 'anillas', 'barra', 'templo'] as const) {
      expect(slides.urlOf(id)).toBeNull()
    }
    expect(slides.blob.value).toBeNull()
    slides.cleanup()
    expect(revoked).toHaveLength(urls.size)
  })

  it('cada URL reemplazada se suelta exactamente una vez', async () => {
    const slides = await ready()
    slides.setOwn(true)
    await finishAll()
    void slides.refresh()
    await finishAll()
    void slides.refresh(['own'])
    await finishAll()
    slides.setOwn(false)
    slides.cleanup()
    expect(urls.size).toBe(9)
    expect([...revoked].sort()).toEqual([...urls.keys()].sort())
  })
})

describe('usePieceSlides.ts (fuente)', () => {
  const SOURCE = readFileSync(
    fileURLToPath(new URL('../usePieceSlides.ts', import.meta.url)),
    'utf8',
  )

  it('no toca el DOM ni guarda la preferencia: eso es de la pantalla', () => {
    expect(SOURCE).not.toMatch(/\bdocument\b|\bwindow\b|createObjectURL|revokeObjectURL/)
    expect(SOURCE).not.toMatch(/useShareReliefStorage|Preferences|localStorage/)
  })

  it('expone cleanup, sin onUnmounted ni console', () => {
    expect(SOURCE).toContain('cleanup')
    expect(SOURCE).not.toContain('onUnmounted')
    expect(SOURCE).not.toMatch(/console\./)
  })
})
