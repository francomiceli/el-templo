/**
 * Las piezas que se deslizan en Compartir (fase 232, D-02): una por fondo y, con foto o video, la
 * propia primero. Sin DOM: el que lo usa inyecta el armado y las URL de objeto.
 *
 * Un solo armado a la vez, para no juntar varios lienzos de 1080 x 1920 en un teléfono con poca
 * memoria; al terminar cada uno se elige el siguiente mirando primero la que se ve. Nada que llegue
 * tarde pisa lo nuevo: cada invalidación le cambia la versión a la pieza.
 *
 * La preferencia de fondo no se guarda acá: eso es de la pantalla.
 */
import { computed, ref, shallowRef } from 'vue'
import type { ComputedRef, Ref } from 'vue'
import { createLogger } from 'src/utils/logger'
import { DEFAULT_PIECE_RELIEF, PIECE_RELIEF_IDS } from './piece-card-layout'
import type { PieceRelief } from './piece-card-layout'

const log = createLogger('usePieceSlides')

/** `own` es la pieza con la foto o el video del alumno. */
export type SlideId = 'own' | PieceRelief

export interface PieceSlidesDeps {
  compose(id: SlideId): Promise<Blob>
  createUrl(blob: Blob): string
  revokeUrl(url: string): void
}

export interface UsePieceSlides {
  slides: ComputedRef<SlideId[]>
  current: Ref<SlideId>
  index: ComputedRef<number>
  urlOf(id: SlideId): string | null
  /** La imagen de la que se ve, solo si coincide con lo pedido: es la que se puede compartir. */
  blob: ComputedRef<Blob | null>
  composing: ComputedRef<boolean>
  failed: ComputedRef<boolean>
  start(first: PieceRelief): Promise<void>
  show(id: SlideId): boolean
  step(delta: 1 | -1): boolean
  setOwn(on: boolean): void
  refresh(ids?: SlideId[]): Promise<void>
  cleanup(): void
}

interface Slide {
  blob: Blob | null
  url: string | null
  /** Falta armarla, o la imagen que tiene ya no coincide con lo pedido. */
  stale: boolean
  failed: boolean
  version: number
}

const EMPTY: Slide = { blob: null, url: null, stale: true, failed: false, version: 0 }

export function usePieceSlides(deps: PieceSlidesDeps): UsePieceSlides {
  const states = shallowRef<Partial<Record<SlideId, Slide>>>({})
  const own = ref(false)
  const current = ref<SlideId>(DEFAULT_PIECE_RELIEF)
  let lastRelief: PieceRelief = DEFAULT_PIECE_RELIEF
  let versions = 0
  let started = false
  let disposed = false
  let running: Promise<void> | null = null

  const slides = computed<SlideId[]>(() =>
    own.value ? ['own', ...PIECE_RELIEF_IDS] : [...PIECE_RELIEF_IDS],
  )
  const index = computed(() => slides.value.indexOf(current.value))

  function slideOf(id: SlideId): Slide {
    return states.value[id] ?? EMPTY
  }

  function write(id: SlideId, next: Slide): void {
    states.value = { ...states.value, [id]: next }
  }

  const blob = computed(() => {
    const slide = slideOf(current.value)
    return slide.stale ? null : slide.blob
  })
  const composing = computed(() => {
    const slide = slideOf(current.value)
    return slide.stale && !slide.failed
  })
  const failed = computed(() => slideOf(current.value).failed)

  function urlOf(id: SlideId): string | null {
    return slideOf(id).url
  }

  function release(url: string | null): void {
    if (url !== null) deps.revokeUrl(url)
  }

  /** La próxima a armar: la que se ve y, después, las más cercanas. */
  function nextPending(): SlideId | null {
    const at = index.value
    let best: SlideId | null = null
    let bestDistance = Number.POSITIVE_INFINITY
    slides.value.forEach((id, i) => {
      const slide = slideOf(id)
      const distance = Math.abs(i - at)
      if (slide.stale && !slide.failed && distance < bestDistance) {
        best = id
        bestDistance = distance
      }
    })
    return best
  }

  async function composeOne(id: SlideId): Promise<void> {
    const version = slideOf(id).version
    const outdated = () => disposed || slideOf(id).version !== version
    try {
      const made = await deps.compose(id)
      if (outdated()) return
      const url = deps.createUrl(made)
      const old = slideOf(id).url
      write(id, { blob: made, url, stale: false, failed: false, version })
      release(old)
    } catch (err: unknown) {
      if (outdated()) return
      // Solo el nombre: el texto de una falla al cargar la imagen trae el comienzo de la foto.
      log.error('No se pudo armar la pieza', {
        slide: id,
        error: err instanceof Error ? err.name : 'unknown',
      })
      // La imagen vieja ya no coincide con lo que el alumno pidió.
      const old = slideOf(id).url
      write(id, { blob: null, url: null, stale: true, failed: true, version })
      release(old)
    }
  }

  async function drain(): Promise<void> {
    // Junta los cambios hechos en el mismo paso (p. ej. `setOwn` y `refresh`) en un solo armado.
    await Promise.resolve()
    let id = nextPending()
    while (!disposed && id !== null) {
      await composeOne(id)
      id = nextPending()
    }
    running = null
  }

  /** Resuelve cuando no queda nada por armar. */
  function pump(): Promise<void> {
    if (!started || disposed) return Promise.resolve()
    running ??= drain()
    return running
  }

  function start(first: PieceRelief): Promise<void> {
    if (!started && !disposed) {
      started = true
      lastRelief = first
      // Con la foto ya puesta (volvió tras un reinicio), la propia sigue siendo la que se ve.
      if (current.value !== 'own') current.value = first
    }
    return pump()
  }

  function show(id: SlideId): boolean {
    if (disposed || id === current.value || !slides.value.includes(id)) return false
    current.value = id
    if (id !== 'own') lastRelief = id
    void pump()
    return true
  }

  function step(delta: 1 | -1): boolean {
    const target = slides.value[index.value + delta]
    return target === undefined ? false : show(target)
  }

  function setOwn(on: boolean): void {
    if (disposed) return
    if (on) {
      own.value = true
      current.value = 'own'
    } else {
      if (!own.value) return
      own.value = false
      if (current.value === 'own') current.value = lastRelief
      const old = slideOf('own').url
      // Versión nueva y no un borrado: así un armado en curso de la foto anterior se descarta.
      write('own', { ...EMPTY, version: ++versions })
      release(old)
    }
    void pump()
  }

  function refresh(ids: SlideId[] = slides.value): Promise<void> {
    if (disposed) return Promise.resolve()
    for (const id of ids) {
      if (!slides.value.includes(id)) continue
      write(id, { ...slideOf(id), stale: true, failed: false, version: ++versions })
    }
    return pump()
  }

  function cleanup(): void {
    if (disposed) return
    disposed = true
    const made = Object.values(states.value)
    states.value = {}
    for (const slide of made) release(slide.url)
  }

  return {
    slides,
    current,
    index,
    urlOf,
    blob,
    composing,
    failed,
    start,
    show,
    step,
    setOwn,
    refresh,
    cleanup,
  }
}
