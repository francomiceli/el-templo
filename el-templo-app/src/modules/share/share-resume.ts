import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { createLogger } from 'src/utils/logger'
import type { PendingPiece } from './piece-spec'
import { PIECE_KINDS, type PieceContent, type PieceKey } from './types'
import type { ExerciseLine } from './year-types'
import { isPickedPhoto, isPickedVideo } from './video-types'
import type { PickedVideo } from './video-types'

// Volver a Compartir cuando el teléfono cerró la app con la cámara o la galería abierta.
//
// La cámara del teléfono es pesada: en un teléfono con poca memoria el sistema cierra la app que
// quedó esperando la foto y, al terminar, la abre de cero. Sin esto el alumno caía en Mi Templo (o
// en el aviso del que venía) y perdía la pieza que estaba armando.
//
// Qué se guarda en el teléfono: solo QUÉ PIEZA estaba abierta y de dónde iba a salir la foto o el
// video, por unos minutos. La foto NO se guarda nunca (D-13): si el teléfono la devuelve al reabrir
// la app (evento `appRestoredResult` de Android) pasa de mano en mano por memoria. Con la cámara
// llega como datos; con la galería única (fase 232) llega la ruta de la copia que dejó el plugin en
// la caché, que por eso ese arranque no borra (`keepsCache`). Si no vuelve (la galería vieja de
// Android, iPhone) el alumno vuelve a Compartir sin foto y la elige otra vez.

const log = createLogger('share-resume')

export const SHARE_RESUME_KEY = 'eltemplo.shareResume'

/**
 * Cuánto vale lo guardado. Sacar o elegir una foto lleva segundos: pasado este tiempo, lo guardado
 * es de un intento abandonado y no se usa.
 */
export const SHARE_RESUME_TTL_MS = 10 * 60 * 1000

/**
 * De dónde iba a salir la foto o el video cuando se cerró la app. `media` es la galería única, que
 * puede devolver cualquiera de los dos. `video-export` es el armado del video: ahí no hay nada que
 * esperar del teléfono, solo avisar que se cortó.
 */
export type ResumeSource =
  | 'camera'
  | 'photos'
  | 'media'
  | 'video-camera'
  | 'video-gallery'
  | 'video-export'

const RESUME_SOURCES: readonly ResumeSource[] = [
  'camera',
  'photos',
  'media',
  'video-camera',
  'video-gallery',
  'video-export',
]

/** Las fuentes que pertenecen al video (no a la foto). */
export function isVideoSource(source: ResumeSource): boolean {
  return source === 'video-camera' || source === 'video-gallery' || source === 'video-export'
}

/**
 * Si al arrancar queda algo en la caché que todavía se va a leer: en ese caso no se borra. Puro.
 */
export function keepsCache(source: ResumeSource): boolean {
  return source === 'video-camera' || source === 'video-gallery' || source === 'media'
}

/**
 * Qué pasó con el video que se estaba eligiendo o grabando cuando la app se cerró: volvió, el
 * alumno canceló, se perdió, o el armado se cortó.
 */
export type RestoredVideo =
  | { kind: 'video'; picked: PickedVideo }
  | { kind: 'canceled' }
  | { kind: 'lost' }
  | { kind: 'export-failed' }

/**
 * Qué pasó con lo que se estaba eligiendo en la galería única cuando la app se cerró. La foto llega
 * como ruta, no como datos: la lee la pantalla.
 */
export type RestoredMedia =
  | { kind: 'photo-file'; path: string }
  | { kind: 'video'; picked: PickedVideo }
  | { kind: 'canceled' }
  | { kind: 'lost' }

export interface ResumePoint {
  source: ResumeSource
  piece: PendingPiece
}

/**
 * Qué pasó con la foto que se estaba eligiendo cuando la app se cerró: llegó, el alumno canceló, o
 * se perdió (el teléfono no la devolvió o no se pudo procesar).
 */
export type RestoredPhoto =
  | { kind: 'photo'; dataUrl: string }
  | { kind: 'canceled' }
  | { kind: 'lost' }

// ── Validación de lo guardado ────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPieceKey(value: unknown): value is PieceKey {
  return (
    isRecord(value) &&
    PIECE_KINDS.some((kind) => kind === value.kind) &&
    typeof value.ref === 'number' &&
    Number.isInteger(value.ref)
  )
}

/** Chequeo de forma: la familia la escribió esta misma app unos minutos antes. */
function isExerciseLine(value: unknown): value is ExerciseLine {
  return (
    isRecord(value) &&
    typeof value.family === 'string' &&
    (value.unit === 'reps' || value.unit === 'minutes') &&
    typeof value.atLeast === 'number' &&
    Number.isFinite(value.atLeast)
  )
}

function isPieceContent(value: unknown): value is PieceContent {
  return (
    isRecord(value) &&
    typeof value.kicker === 'string' &&
    isRecord(value.hero) &&
    typeof value.hero.value === 'string' &&
    typeof value.hero.unit === 'string' &&
    Array.isArray(value.exercises) &&
    value.exercises.every(isExerciseLine) &&
    (value.days === undefined ||
      (Array.isArray(value.days) && value.days.every((day) => typeof day === 'string'))) &&
    typeof value.messageLead === 'string'
  )
}

function isPendingPiece(value: unknown): value is PendingPiece {
  return (
    isRecord(value) &&
    isPieceKey(value.key) &&
    isPieceContent(value.content) &&
    typeof value.compact === 'boolean'
  )
}

function isResumeSource(value: unknown): value is ResumeSource {
  return RESUME_SOURCES.some((known) => known === value)
}

/**
 * Lee lo guardado. `null` si no hay nada, si no es lo que esta versión guarda o si ya venció. Puro.
 */
export function parseResumePoint(raw: string | null, now: number): ResumePoint | null {
  if (!raw) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed) || parsed.v !== 1) return null
  const { at, source, piece } = parsed
  if (typeof at !== 'number' || !Number.isFinite(at)) return null
  // Vencido, o guardado "en el futuro" (cambió el reloj del teléfono): no se usa.
  if (Math.abs(now - at) > SHARE_RESUME_TTL_MS) return null
  if (!isResumeSource(source) || !isPendingPiece(piece)) return null
  return { source, piece }
}

// ── Lo que queda en el teléfono (solo en la app instalada) ───────────────────

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * Anota qué pieza está abierta, justo antes de abrir la cámara o la galería. Mejor esfuerzo: si no
 * se puede guardar, la foto se elige igual. No rechaza.
 */
export async function saveResumePoint(
  piece: PendingPiece,
  source: ResumeSource,
  now: number = Date.now(),
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    const value = JSON.stringify({
      v: 1,
      at: now,
      source,
      piece: { key: piece.key, content: piece.content, compact: piece.compact },
    })
    await Preferences.set({ key: SHARE_RESUME_KEY, value })
  } catch (err: unknown) {
    log.warn('save failed', { err: messageOf(err) })
  }
}

/** Borra lo anotado: la foto ya volvió, el alumno salió de Compartir o cerró sesión. No rechaza. */
export async function clearResumePoint(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  try {
    await Preferences.remove({ key: SHARE_RESUME_KEY })
  } catch (err: unknown) {
    log.warn('clear failed', { err: messageOf(err) })
  }
}

/**
 * Al abrir la app: devuelve lo anotado y lo borra en el mismo paso (se usa una sola vez, así una
 * falla al volver a Compartir no se repite en cada apertura). No rechaza.
 */
export async function takeResumePoint(now: number = Date.now()): Promise<ResumePoint | null> {
  if (!Capacitor.isNativePlatform()) return null
  try {
    const { value } = await Preferences.get({ key: SHARE_RESUME_KEY })
    if (value === null) return null
    await Preferences.remove({ key: SHARE_RESUME_KEY })
    return parseResumePoint(value, now)
  } catch (err: unknown) {
    log.warn('take failed', { err: messageOf(err) })
    return null
  }
}

// ── La foto que Android devuelve al reabrir la app ───────────────────────────

/**
 * Traduce el evento `appRestoredResult` de Capacitor. `null` si no es el resultado de pedir una
 * foto (`Camera.getPhoto`). Puro.
 */
export function restoredPhotoOf(event: unknown): RestoredPhoto | null {
  if (!isRecord(event) || event.pluginId !== 'Camera' || event.methodName !== 'getPhoto') {
    return null
  }
  if (event.success === true) {
    const base64 = isRecord(event.data) ? event.data.base64String : null
    if (typeof base64 === 'string' && base64 !== '') {
      return { kind: 'photo', dataUrl: `data:image/jpeg;base64,${base64}` }
    }
    return { kind: 'lost' }
  }
  const message = isRecord(event.error) ? event.error.message : null
  // Cancelar la cámara no es un error.
  if (typeof message === 'string' && /cancel/i.test(message)) return { kind: 'canceled' }
  return { kind: 'lost' }
}

/** Cancelar la galería o la cámara del plugin de video no es un error. */
function isCanceled(error: unknown): boolean {
  if (!isRecord(error)) return false
  const { code, message } = error
  return code === 'CANCELED' || (typeof message === 'string' && /cancel/i.test(message))
}

/**
 * Traduce el evento `appRestoredResult` de Capacitor para el video. `null` si no es el resultado de
 * `TemploVideo.pickVideo` / `recordVideo`. Puro.
 */
export function restoredVideoOf(event: unknown): RestoredVideo | null {
  if (!isRecord(event) || event.pluginId !== 'TemploVideo') return null
  if (event.methodName !== 'pickVideo' && event.methodName !== 'recordVideo') return null
  if (event.success === true) {
    return isPickedVideo(event.data) ? { kind: 'video', picked: event.data } : { kind: 'lost' }
  }
  return isCanceled(event.error) ? { kind: 'canceled' } : { kind: 'lost' }
}

/**
 * Traduce el evento `appRestoredResult` de Capacitor para la galería única
 * (`TemploVideo.pickMedia`). `null` si es de otra cosa. Puro.
 */
export function restoredMediaOf(event: unknown): RestoredMedia | null {
  if (!isRecord(event) || event.pluginId !== 'TemploVideo') return null
  if (event.methodName !== 'pickMedia') return null
  if (event.success === true) {
    if (isPickedPhoto(event.data)) return { kind: 'photo-file', path: event.data.photoPath }
    return isPickedVideo(event.data) ? { kind: 'video', picked: event.data } : { kind: 'lost' }
  }
  return isCanceled(event.error) ? { kind: 'canceled' } : { kind: 'lost' }
}

// Pasamanos en memoria entre el arranque (que recibe el resultado) y la pantalla de Compartir (que
// lo usa). Puede llegar antes o después de que la pantalla exista: sirve en los dos órdenes. Solo
// lo toma la primera pantalla de Compartir de la apertura; cuando esa pantalla se cierra, lo que
// llegue después se descarta. Un pasamanos para la foto, otro para el video y otro para la galería
// única.

interface Handoff<T> {
  offer(value: T): void
  claim(listener: (value: T) => void): () => void
}

function createHandoff<T>(): Handoff<T> {
  let offered: T | null = null
  let waiting: ((value: T) => void) | null = null
  let closed = false
  return {
    offer(value) {
      if (closed) return
      if (waiting !== null) {
        const deliver = waiting
        waiting = null
        deliver(value)
        return
      }
      offered = value
    },
    claim(listener) {
      if (closed) return () => undefined
      if (offered !== null) {
        const value = offered
        offered = null
        listener(value)
      } else {
        waiting = listener
      }
      return () => {
        closed = true
        offered = null
        waiting = null
      }
    },
  }
}

const photoHandoff = createHandoff<RestoredPhoto>()
const videoHandoff = createHandoff<RestoredVideo>()
const mediaHandoff = createHandoff<RestoredMedia>()

/** El arranque deja la foto (o el aviso de que se perdió) para la pantalla de Compartir. */
export function offerRestoredPhoto(photo: RestoredPhoto): void {
  photoHandoff.offer(photo)
}

/**
 * La pantalla de Compartir pide la foto recuperada. Si ya llegó, la recibe en el acto; si no, cuando
 * llegue. Devuelve la función para dejar de esperar (al salir de la pantalla), que además descarta
 * lo que no se usó.
 */
export function claimRestoredPhoto(listener: (photo: RestoredPhoto) => void): () => void {
  return photoHandoff.claim(listener)
}

/** El arranque deja el video (o el aviso de lo que pasó) para la pantalla de Compartir. */
export function offerRestoredVideo(video: RestoredVideo): void {
  videoHandoff.offer(video)
}

/** Igual que `claimRestoredPhoto`, para el video. */
export function claimRestoredVideo(listener: (video: RestoredVideo) => void): () => void {
  return videoHandoff.claim(listener)
}

/** El arranque deja lo elegido en la galería única (o el aviso) para la pantalla de Compartir. */
export function offerRestoredMedia(media: RestoredMedia): void {
  mediaHandoff.offer(media)
}

/** Igual que `claimRestoredPhoto`, para la galería única. */
export function claimRestoredMedia(listener: (media: RestoredMedia) => void): () => void {
  return mediaHandoff.claim(listener)
}
