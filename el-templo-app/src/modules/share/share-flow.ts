import axios from 'axios'
import { createLogger } from 'src/utils/logger'
import { postShareEvent } from './share-api'
import { sendImage, sendTextOnly } from './send-image'
import { sendVideo } from './send-video'
import { noLeaveWatch, watchAndroidLeave } from './leave-watch'
import type { LeaveWatch } from './leave-watch'
import type { SendOutcome } from './send-image'
import type { ShareLook } from './share-api'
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
  /** Con qué sale la pieza (foto, video o fondo): viaja con `shared`, solo para los informes. */
  look?: ShareLook
}

export interface RunShareDeps {
  postEvent: typeof postShareEvent
  send: (blob: Blob, text: string) => Promise<SendOutcome>
  /** Avisa si la app quedó detrás de otra con el menú abierto. Sin esto, no escucha nada. */
  watchLeave?: () => LeaveWatch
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

const DEFAULT_DEPS: RunShareDeps = {
  postEvent: postShareEvent,
  send: sendImage,
  watchLeave: watchAndroidLeave,
}

/** Resultado de mandar `shared`: nunca lanza. */
interface SharedPost {
  auraAwarded: number
  rejected: boolean
}

/**
 * Manda `shared` sin lanzar nunca: solo informa si el servidor lo rechazó con un 400. Con `look`
 * manda además con qué salió la pieza; sin él la llamada es la de siempre.
 */
function postShared(
  key: PieceKey,
  postEvent: RunShareDeps['postEvent'],
  look?: ShareLook,
): Promise<SharedPost> {
  const posted = look ? postEvent(key, 'shared', null, look) : postEvent(key, 'shared')
  return posted.then(
    (result) => ({ auraAwarded: result.auraAwarded, rejected: false }),
    (err: unknown) => {
      log.warn('No se pudo registrar el compartido', {
        message: err instanceof Error ? err.message : String(err),
      })
      return { auraAwarded: 0, rejected: axios.isAxiosError(err) && err.response?.status === 400 }
    },
  )
}

/**
 * El gesto en sí, con el envío como función: orden exacto:
 *  1. abre el menú del teléfono (lo primero, dentro del gesto del alumno: en la web, esperar la red
 *     antes hace perder el permiso del gesto);
 *  2. SOLO si el menú terminó en compartido, manda el evento `shared` y espera el Aura acreditada;
 *  3. si el alumno eligió una app y el teléfono dijo cuál, la reporta (opcional, D-30), después de
 *     `shared` para que el servidor ya tenga la pieza como compartida.
 *
 * Excepción del paso 2 en Android (2026-12-17): si con el menú abierto la app queda detrás de otra
 * (el alumno eligió WhatsApp, Instagram…), `shared` sale EN ESE MOMENTO, sin esperar a que el menú
 * conteste. El plugin recién contesta cuando el alumno vuelve a El Templo, y muchos no vuelven: el
 * compartido se perdía. Es la misma regla con la que el plugin da algo por compartido (la app se
 * detuvo con el menú abierto), solo que antes. Cuando el alumno vuelve, ya no se manda `shared` otra
 * vez: solo la app elegida. Ver `leave-watch.ts`.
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
  watchLeave: () => LeaveWatch,
  open: () => Promise<SendOutcome>,
  look?: ShareLook,
): Promise<RunShareResult> {
  const watch = watchLeave()
  let early: Promise<SharedPost> | null = null
  let outcome: SendOutcome
  try {
    const opened = open()
    const first = await Promise.race([opened, watch.left.then(() => 'left' as const)])
    if (first === 'left') {
      // El alumno se fue a otra app con el menú abierto: registrar ya, puede que no vuelva.
      early = postShared(key, postEvent, look)
      outcome = await opened
    } else {
      outcome = first
    }
  } finally {
    watch.stop()
  }

  // Sin salida temprana, solo cuenta lo que el menú dio por compartido.
  if (early === null && outcome.kind !== 'shared') {
    return { outcome, auraAwarded: 0, rejected: false }
  }

  const { auraAwarded, rejected } = await (early ?? postShared(key, postEvent, look))

  const target = outcome.kind === 'shared' ? outcome.target : null
  if (target) {
    postEvent(key, 'shared_result', target).catch((err: unknown) => {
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
  return runGesture(
    input.key,
    deps.postEvent,
    deps.watchLeave ?? noLeaveWatch,
    () => deps.send(input.blob, input.text),
    input.look,
  )
}

export interface RunShareLinkInput {
  key: PieceKey
  /** La frase completa con el link adentro. */
  text: string
}

export interface RunShareLinkDeps {
  postEvent: typeof postShareEvent
  sendText: (text: string) => Promise<SendOutcome>
  /** Igual que en `RunShareDeps`. */
  watchLeave?: () => LeaveWatch
}

const DEFAULT_LINK_DEPS: RunShareLinkDeps = {
  postEvent: postShareEvent,
  sendText: sendTextOnly,
  watchLeave: watchAndroidLeave,
}

/**
 * Respaldo cuando la imagen no se pudo armar: el mismo gesto, pero abre el menú del teléfono solo
 * con el texto y el link (sin imagen). Registra el evento igual que `runShare`.
 */
export async function runShareLink(
  input: RunShareLinkInput,
  deps: RunShareLinkDeps = DEFAULT_LINK_DEPS,
): Promise<RunShareResult> {
  return runGesture(input.key, deps.postEvent, deps.watchLeave ?? noLeaveWatch, () =>
    deps.sendText(input.text),
  )
}

export interface RunShareVideoInput {
  key: PieceKey
  /** Ruta `file://` del MP4 armado. */
  uri: string
  /** La frase completa con el link adentro. */
  text: string
}

export interface RunShareVideoDeps {
  postEvent: typeof postShareEvent
  sendVideo: (uri: string, text: string) => Promise<SendOutcome>
  /** Igual que en `RunShareDeps`. */
  watchLeave?: () => LeaveWatch
}

const DEFAULT_VIDEO_DEPS: RunShareVideoDeps = {
  postEvent: postShareEvent,
  sendVideo,
  watchLeave: watchAndroidLeave,
}

/** El mismo gesto que `runShare`, con el MP4 y `media: 'video'` en el registro. */
export async function runShareVideo(
  input: RunShareVideoInput,
  deps: RunShareVideoDeps = DEFAULT_VIDEO_DEPS,
): Promise<RunShareResult> {
  return runGesture(
    input.key,
    deps.postEvent,
    deps.watchLeave ?? noLeaveWatch,
    () => deps.sendVideo(input.uri, input.text),
    { media: 'video' },
  )
}
