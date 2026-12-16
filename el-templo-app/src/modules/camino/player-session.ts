/**
 * Tu camino (fase 228, plan 17) — controlador del reproductor en el splash y en los ping pongs.
 *
 * Es PURO: sin Vue, sin Pinia, sin router. La página (`CaminoPlayerPage.vue`) le inyecta el store, la cola de
 * eventos, el `replace` del router y la marca local, y así cada punto de «fallar abierto» (F3 a F7, F10, F11 y
 * A18) se prueba por su causa en un test en entorno `node`.
 *
 * Regla de oro (R-01): NADA de lo que pase acá deja al alumno encerrado. Toda salida es `replace` a Mi Templo
 * (nunca `push`: el botón «atrás» no vuelve al splash) y ningún método de este objeto lanza ni espera a la red:
 *
 *  - F3: capítulo o pantallas inexistentes → Mi Templo + evento `error` (`content_missing`).
 *  - F4: excepción al dibujar o en un manejador → `fail()`: evento `error`, `log.error` y Mi Templo, UNA sola vez.
 *  - F5: `markSplashShown` falla → igual se muestra (la marca local es la segunda defensa).
 *  - F6: `completeStepAwarded` / `skipStep` fallan → «Saltear» y el cierre navegan igual, sin esperar la promesa.
 *  - F7: la cola de eventos lanza → se anota y el avance sigue.
 *  - F10: `router.replace` rechaza → se anota, no se propaga.
 *  - F11: con la marca local ya escrita (recarga o reapertura a mitad del splash) → Mi Templo sin splash.
 *  - A18: `/bienvenida` abierta a mano por quien no es `nuevo` o ya no tiene el splash pendiente → Mi Templo sin
 *    escribir nada.
 *
 * Los modos `metodo` y `dev` no escriben en la API ni registran eventos (outline §5): solo el splash y el ping
 * pong. Sin datos personales en eventos ni logs: solo paso, pantalla, opción y código (T-228-17-04).
 */
import type { CaminoCompleteBody, CaminoEventInput } from 'src/types/camino'
import type { CaminoChapter, CaminoScreenKind } from './camino-content'
import type { CaminoEntryMode } from './entry'
import { caminoModeWrites, type CaminoPlayerMode } from './player'

/** Dónde cae el alumno ante cualquier falla o al terminar: Mi Templo. */
export const CAMINO_HOME_ROUTE = { name: 'mi-templo' } as const

/** Máximo de `choice` que acepta la API (`schemas.ts`): más largo tumbaría el lote entero. */
const CHOICE_MAX = 60

/** Pantallas y pasos que acepta la API: de 1 a 7. Fuera de rango el campo se omite en vez de tumbar el lote. */
function inRange(n: number | undefined): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 7
}

export type CaminoPlayerMount =
  | { ok: true; mode: 'splash' | 'pingpong'; step: number }
  | { ok: false; errorCode: 'content_missing'; step: number | null }

/**
 * Qué se monta según la ruta. `camino-splash` es el capítulo I; `camino-ping-pong` toma `:step` (1 a 7). Un paso
 * fuera de rango, que no sea un número, un capítulo que no existe o sin pantallas dan `content_missing` (F3,
 * T-228-17-01). Nunca lanza.
 */
export function resolveCaminoPlayerMount(i: {
  routeName: string | null | undefined
  stepParam: unknown
  chapter: (step: number) => CaminoChapter | null
}): CaminoPlayerMount {
  try {
    let mode: 'splash' | 'pingpong'
    let step: number | null
    if (i.routeName === 'camino-splash') {
      mode = 'splash'
      step = 1
    } else if (i.routeName === 'camino-ping-pong') {
      mode = 'pingpong'
      const raw: unknown = Array.isArray(i.stepParam) ? i.stepParam[0] : i.stepParam
      const text = typeof raw === 'number' ? String(raw) : raw
      step = typeof text === 'string' && /^[1-7]$/.test(text) ? Number(text) : null
    } else {
      return { ok: false, errorCode: 'content_missing', step: null }
    }
    if (step === null) return { ok: false, errorCode: 'content_missing', step: null }
    const chapter = i.chapter(step)
    if (chapter === null || chapter.screens.length === 0) {
      return { ok: false, errorCode: 'content_missing', step }
    }
    return { ok: true, mode, step }
  } catch {
    return { ok: false, errorCode: 'content_missing', step: null }
  }
}

/** Lo que el controlador usa del store de Tu camino (ninguna función lanza; ver `useCaminoStore`). */
export interface CaminoPlayerStore {
  /** Completa el capítulo y resuelve con el Aura que acreditó ESE pedido, o null si no se sabe (plan 30). */
  completeStepAwarded(step: number, body: CaminoCompleteBody): Promise<number | null>
  skipStep(step: number): Promise<boolean>
  markSplashShown(): Promise<void>
}

export type CaminoPlayerEventDraft = Omit<CaminoEventInput, 'appVersion' | 'platform'>

export interface CaminoPlayerSessionDeps {
  mode: CaminoPlayerMode
  step: number
  userId: number | undefined
  store: CaminoPlayerStore
  track: (event: CaminoPlayerEventDraft) => void
  replace: (to: typeof CAMINO_HOME_ROUTE) => Promise<unknown>
  hasLocalMark: (userId: number | undefined) => boolean
  writeLocalMark: (userId: number | undefined) => void
  /**
   * Avisa cuánto acreditó el servidor al completar el capítulo (la moneda del cierre, plan 30). Solo se llama con
   * un número válido: sin respuesta, con falla o con tardanza nunca se llama y el cierre queda sin moneda.
   */
  onAwarded?: (awarded: number) => void
  /** Modo de entrada del perfil (A18). Solo cuenta en el splash. */
  entryMode: CaminoEntryMode
  /** El servidor todavía ofrece el splash a este alumno (A18). Solo cuenta en el splash. */
  splashPending: boolean
  log: {
    warn: (message: string, data?: Record<string, unknown>) => void
    error: (message: string, data?: Record<string, unknown>) => void
  }
}

export type CaminoPlayerFailCode = 'render' | 'handler' | 'content_missing'

export interface CaminoPlayerSession {
  /** `'exit'`: ya se mandó al alumno a Mi Templo y NO hay que dibujar nada. */
  start(): 'show' | 'exit'
  shown(screen: number): void
  skip(screen: number): void
  answer(screen: number, choice: string, correct: boolean | null): void
  enterScreen(kind: CaminoScreenKind, body: CaminoCompleteBody): void
  finish(): void
  fail(code: CaminoPlayerFailCode, err?: unknown, screen?: number): void
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export function createCaminoPlayerSession(deps: CaminoPlayerSessionDeps): CaminoPlayerSession {
  const { log } = deps
  // Solo el splash y el ping pong escriben: El método (repaso) y la ruta de desarrollo no dejan rastro.
  const writes = caminoModeWrites(deps.mode)
  const step = inRange(deps.step) ? deps.step : undefined
  // `true` apenas se mandó (o se intentó mandar) al alumno a Mi Templo: después nada más navega ni registra.
  let exited = false
  let completeCalled = false

  /** Registro de mejor esfuerzo (F7): una cola que lanza no frena nada. */
  function record(draft: CaminoPlayerEventDraft): void {
    if (!writes) return
    try {
      deps.track(step === undefined ? draft : { ...draft, step })
    } catch (err: unknown) {
      log.warn('No se pudo registrar el evento de Tu camino', { error: messageOf(err) })
    }
  }

  /** Llamada al store sin esperar: una promesa que rechaza (F6) se anota, una excepción síncrona se propaga al `try` del llamador. */
  function callStore(action: () => Promise<unknown>): void {
    const pending = action()
    void Promise.resolve(pending).catch((err: unknown) => {
      log.warn('El store de Tu camino rechazó una escritura', { error: messageOf(err) })
    })
  }

  /** Salida única: `replace` a Mi Templo, una sola vez, sin esperar y sin propagar nada (F10). */
  function go(): void {
    if (exited) return
    exited = true
    try {
      void Promise.resolve(deps.replace(CAMINO_HOME_ROUTE)).catch((err: unknown) => {
        log.warn('No se pudo salir a Mi Templo', { error: messageOf(err) })
      })
    } catch (err: unknown) {
      log.warn('No se pudo salir a Mi Templo', { error: messageOf(err) })
    }
  }

  function fail(code: CaminoPlayerFailCode, err?: unknown, screen?: number): void {
    // Idempotente: una falla después de otra salida (o dos fallas seguidas) no repite eventos ni navegación.
    if (exited) return
    const base: CaminoPlayerEventDraft = { event: 'error', errorCode: code }
    record(inRange(screen) ? { ...base, screen } : base)
    try {
      if (code === 'content_missing') {
        log.warn('Contenido de Tu camino no disponible', { step: deps.step })
      } else {
        log.error('Falla del reproductor de Tu camino', {
          code,
          step: deps.step,
          error: err === undefined ? undefined : messageOf(err),
        })
      }
    } catch {
      // Un log que falla no puede dejar al alumno en la pantalla: la salida va igual.
    }
    go()
  }

  /** Envuelve un manejador: cualquier excepción termina en `fail('handler')`, nunca se propaga (F4). */
  function guarded(screen: number | undefined, action: () => void): void {
    try {
      action()
    } catch (err: unknown) {
      fail('handler', err, screen)
    }
  }

  return {
    start() {
      try {
        if (exited) return 'exit'
        if (deps.mode === 'splash') {
          // A18: `/bienvenida` abierta a mano. Solo el camino nuevo con el splash pendiente lo ve.
          if (deps.entryMode !== 'nuevo' || !deps.splashPending) {
            go()
            return 'exit'
          }
          // F11: ya se montó antes (recarga o reapertura a mitad del splash).
          if (deps.hasLocalMark(deps.userId)) {
            go()
            return 'exit'
          }
          // T-10: la marca local se escribe ANTES de la primera pantalla; el servidor, sin esperarlo (F5).
          deps.writeLocalMark(deps.userId)
          callStore(() => deps.store.markSplashShown())
        }
        return 'show'
      } catch (err: unknown) {
        fail('handler', err)
        return 'exit'
      }
    },

    shown(screen) {
      if (exited) return
      guarded(screen, () => record({ event: 'shown', screen }))
    },

    skip(screen) {
      if (!writes || exited) return
      guarded(screen, () => {
        record({ event: 'skipped', screen })
        // Saltear el cierre de un capítulo ya completado no lo cuenta como salteado.
        if (!completeCalled && step !== undefined) {
          callStore(() => deps.store.skipStep(step))
        }
        go()
      })
    },

    answer(screen, choice, correct) {
      if (exited) return
      guarded(screen, () => {
        const draft: CaminoPlayerEventDraft = {
          event: 'answered',
          screen,
          choice: choice.slice(0, CHOICE_MAX),
        }
        record(correct === null ? draft : { ...draft, correct })
      })
    },

    enterScreen(kind, body) {
      if (!writes || exited || kind !== 'cierre' || completeCalled) return
      guarded(undefined, () => {
        completeCalled = true
        if (step !== undefined) {
          // Sin `async`: una excepción síncrona del store sigue siendo F4 (`guarded`), como antes del plan 30.
          callStore(() =>
            deps.store.completeStepAwarded(step, body).then((awarded) => {
              if (awarded !== null && !exited) deps.onAwarded?.(awarded)
            }),
          )
        }
      })
    },

    finish() {
      if (!writes || exited) return
      guarded(undefined, () => {
        record({ event: 'completed' })
        go()
      })
    },

    fail,
  }
}
