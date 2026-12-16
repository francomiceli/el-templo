import axios from 'axios'
import { createLogger } from 'src/utils/logger'
import { postShareEvent } from './share-api'
import { sendImage, sendTextOnly } from './send-image'
import type { SendOutcome } from './send-image'
import type { PieceKey } from './types'

// Fase 223 (plan 12): el gesto del botón "Compartir" en una sola función con sus dependencias
// inyectables: abre el menú del teléfono y, solo si el alumno compartió, registra el evento. La pantalla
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
  /**
   * Fase 227 (A11): el servidor rechazó el evento `shared` con un 400 (p. ej. la semana o el mes
   * ya dejaron de ser los que se ofrecen). El menú igual se abrió; la pantalla avisa que no suma Aura.
   */
  rejected: boolean
}

const DEFAULT_DEPS: RunShareDeps = { postEvent: postShareEvent, send: sendImage }

/**
 * El gesto en sí, con el envío como función: orden exacto:
 *  1. abre el menú del teléfono (lo primero, dentro del gesto del alumno: en la web, esperar la red
 *     antes hace perder el permiso del gesto);
 *  2. SOLO si el menú terminó en compartido, manda el evento `shared` y espera el Aura acreditada;
 *  3. si el alumno eligió una app y el teléfono dijo cuál, la reporta (opcional, D-30), después de
 *     `shared` para que el servidor ya tenga la pieza como compartida.
 *
 * Reemplaza D-31 (Franco, 2026-12-12, al probar en local: «me tomó como si lo hubiese compartido
 * cuando en realidad no sucedió»): cerrar el menú sin elegir nada (`canceled`), el menú de un
 * navegador que no avisa si se compartió (`unconfirmed`, Windows; 2026-12-14), la descarga de
 * respaldo (`downloaded`) y el fallo (`failed`) NO cuentan: ni Aura ni «ya compartido». El menú del
 * sistema sí avisa la cancelación (iOS/Android: "Share canceled"; web: `AbortError`), a diferencia de
 * los botones por canal de D-25. Nunca lanza: un evento que falla jamás frena al alumno.
 */
async function runGesture(
  key: PieceKey,
  postEvent: RunShareDeps['postEvent'],
  open: () => Promise<SendOutcome>,
): Promise<RunShareResult> {
  const outcome = await open()
  if (outcome.kind !== 'shared') return { outcome, auraAwarded: 0, rejected: false }

  // `shared` nunca lanza ni frena al alumno: solo informa si el servidor lo rechazó con un 400.
  const { auraAwarded, rejected } = await postEvent(key, 'shared').then(
    (result) => ({ ...result, rejected: false }),
    (err: unknown) => {
      log.warn('No se pudo registrar el compartido', {
        message: err instanceof Error ? err.message : String(err),
      })
      return { auraAwarded: 0, rejected: axios.isAxiosError(err) && err.response?.status === 400 }
    },
  )

  if (outcome.target) {
    postEvent(key, 'shared_result', outcome.target).catch((err: unknown) => {
      log.warn('No se pudo registrar la app elegida', {
        message: err instanceof Error ? err.message : String(err),
      })
    })
  }

  return { outcome, auraAwarded: Number.isFinite(auraAwarded) ? auraAwarded : 0, rejected }
}

export async function runShare(
  input: RunShareInput,
  deps: RunShareDeps = DEFAULT_DEPS,
): Promise<RunShareResult> {
  return runGesture(input.key, deps.postEvent, () => deps.send(input.blob, input.text))
}

export interface RunShareLinkInput {
  key: PieceKey
  /** La frase completa con el link adentro. */
  text: string
}

export interface RunShareLinkDeps {
  postEvent: typeof postShareEvent
  sendText: (text: string) => Promise<SendOutcome>
}

const DEFAULT_LINK_DEPS: RunShareLinkDeps = { postEvent: postShareEvent, sendText: sendTextOnly }

/**
 * Respaldo cuando la imagen no se pudo armar: el mismo gesto, pero abre el menú del teléfono solo
 * con el texto y el link (sin imagen). Registra el evento igual que `runShare`.
 */
export async function runShareLink(
  input: RunShareLinkInput,
  deps: RunShareLinkDeps = DEFAULT_LINK_DEPS,
): Promise<RunShareResult> {
  return runGesture(input.key, deps.postEvent, () => deps.sendText(input.text))
}
