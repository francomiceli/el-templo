import { createLogger } from 'src/utils/logger'
import { postShareEvent } from './share-api'
import type { ShareEventResult } from './share-api'
import { sendImage } from './send-image'
import type { SendOutcome } from './send-image'
import type { PieceKey } from './types'

// Fase 223 (plan 12): el gesto del botón "Compartir" en una sola función con sus dependencias
// inyectables: registra el evento, abre el menú del teléfono y reporta el compartido. La pantalla
// solo decide qué mostrar con el resultado.

const log = createLogger('share-flow')

export interface RunShareInput {
  key: PieceKey
  blob: Blob
  /** La frase completa con el link adentro (el link NO va aparte). */
  text: string
}

export interface RunShareDeps {
  postEvent: typeof postShareEvent
  send: (blob: Blob, text: string) => Promise<SendOutcome>
}

export interface RunShareResult {
  outcome: SendOutcome
  /** Aura que el servidor acreditó en ESTE toque (0 si ya estaba cobrada o si el evento falló). */
  auraAwarded: number
}

const DEFAULT_DEPS: RunShareDeps = { postEvent: postShareEvent, send: sendImage }

/**
 * Orden exacto:
 *  1. arranca el evento `shared` SIN esperarlo: el menú tiene que abrirse dentro del gesto del
 *     alumno (en la web, esperar la red hace perder el permiso del gesto);
 *  2. abre el menú del teléfono;
 *  3. espera el evento para devolver el Aura acreditada;
 *  4. si el alumno eligió una app y el teléfono dijo cuál, la reporta (opcional, D-30).
 *
 * D-31: el Aura se acredita al tocar "Compartir", una vez por pieza. Se acepta que el alumno toque
 * y después cancele el menú. Nunca lanza: un evento que falla jamás frena al alumno.
 */
export async function runShare(
  input: RunShareInput,
  deps: RunShareDeps = DEFAULT_DEPS,
): Promise<RunShareResult> {
  const sharedEvent: Promise<ShareEventResult> = deps
    .postEvent(input.key, 'shared')
    .catch((err: unknown): ShareEventResult => {
      log.warn('No se pudo registrar el compartido', {
        message: err instanceof Error ? err.message : String(err),
      })
      return { auraAwarded: 0 }
    })

  const outcome = await deps.send(input.blob, input.text)
  const { auraAwarded } = await sharedEvent

  if (outcome.kind === 'shared' && outcome.target) {
    deps.postEvent(input.key, 'shared_result', outcome.target).catch((err: unknown) => {
      log.warn('No se pudo registrar la app elegida', {
        message: err instanceof Error ? err.message : String(err),
      })
    })
  }

  return { outcome, auraAwarded: Number.isFinite(auraAwarded) ? auraAwarded : 0 }
}
