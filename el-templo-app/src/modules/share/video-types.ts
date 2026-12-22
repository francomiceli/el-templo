/**
 * Contrato entre la app y el plugin nativo `TemploVideo` (fase 229, plan 01). TypeScript puro: sin
 * Vue, sin DOM y sin red. El video nunca viaja por el puente como datos: solo rutas, números y
 * textos cortos.
 */
import type { PluginListenerHandle } from '@capacitor/core'
import type { PieceKind } from './types'

/** Tope del video armado: si el original es más largo, se usa el principio. */
export const VIDEO_MAX_MS = 30000
export const VIDEO_MAX_SECONDS = 30
/** Tope de espera del armado; pasado este tiempo el plugin corta con `TIMEOUT`. */
export const VIDEO_COMPOSE_TIMEOUT_MS = 120000
/** Margen que la app espera de más antes de darse por vencida por su cuenta. */
export const VIDEO_COMPOSE_GRACE_MS = 10000
/** Dónde queda el sticker (PNG transparente) en `Directory.Cache`. */
export const VIDEO_STICKER_PATH = 'share/sticker.png'
/**
 * El sticker que se guarda en las fotos (fase 232). Ruta aparte para no pisar el del video mientras
 * se está armando.
 */
export const PHOTOS_STICKER_PATH = 'share/sticker-fotos.png'
/** Piezas que admiten video (S-01 de la 229; las hazañas desde la 232, D-08). */
export const VIDEO_PIECE_KINDS = ['invite', 'week', 'month', 'achievement'] as const

/**
 * Lo que devuelve elegir o grabar. Las rutas son `file://` en las dos plataformas, salvo `source`
 * en Android cuando el Photo Picker da un `content://`.
 */
export interface PickedVideo {
  source: string
  posterPath: string
  durationMs: number
  width: number
  height: number
}

/** Una foto elegida de la galería, ya derecha y achicada: `photoPath` es siempre `file://`. */
export interface PickedPhoto {
  photoPath: string
  width: number
  height: number
}

/** Lo que devuelve la galería única: se distinguen por la forma. */
export type PickedMedia = PickedPhoto | PickedVideo

/** Funciones que no tiene el plugin de las apps ya instaladas (1.12.0). */
export interface MediaFeatures {
  pickMedia: boolean
  saveImage: boolean
}

/** Lo que devuelve el armado: `uri` es siempre `file://`. */
export interface ComposedVideo {
  uri: string
  durationMs: number
  width: number
  height: number
  sizeBytes: number
}

export const VIDEO_ERROR_CODES = [
  'CANCELED',
  'PERMISSION',
  'NO_CAMERA',
  'UNREADABLE',
  'UNAVAILABLE',
  'BUSY',
  'TIMEOUT',
  'ENCODER',
  'FAILED',
] as const

export type VideoErrorCode = (typeof VIDEO_ERROR_CODES)[number]

export interface TemploVideoPlugin {
  isAvailable(): Promise<{
    available: boolean
    canRecord: boolean
    canPickMedia?: boolean
    canSaveImage?: boolean
  }>
  pickVideo(): Promise<PickedVideo>
  /** Una sola galería para fotos y videos. Solo si `mediaFeaturesOf` dice `pickMedia`. */
  pickMedia(): Promise<PickedMedia>
  /** Guarda un PNG de la caché en las fotos del teléfono. Solo si `mediaFeaturesOf` dice `saveImage`. */
  saveImage(options: { path: string; name: string }): Promise<{ saved: boolean }>
  recordVideo(options: { maxSeconds: number }): Promise<PickedVideo>
  compose(options: {
    source: string
    stickerPath: string
    maxDurationMs: number
    timeoutMs: number
  }): Promise<ComposedVideo>
  cancel(): Promise<void>
  clearCache(): Promise<void>
  addListener(
    eventName: 'progress',
    listener: (event: { percent: number }) => void,
  ): Promise<PluginListenerHandle>
}

// ── Validación de lo que devuelve el plugin (se trata como dato sin confianza) ──────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function isFileUri(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('file://')
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

export function isPickedVideo(value: unknown): value is PickedVideo {
  return (
    isRecord(value) &&
    isText(value.source) &&
    isFileUri(value.posterPath) &&
    isPositive(value.durationMs) &&
    isPositive(value.width) &&
    isPositive(value.height)
  )
}

export function isPickedPhoto(value: unknown): value is PickedPhoto {
  return (
    isRecord(value) &&
    isFileUri(value.photoPath) &&
    isPositive(value.width) &&
    isPositive(value.height)
  )
}

/**
 * Lee la respuesta de `isAvailable()`, que el plugin 1.12.0 contesta sin las claves nuevas. Preguntar
 * por un método que no existe no sirve: `isPluginAvailable` da `true` igual en las apps viejas.
 */
export function mediaFeaturesOf(info: unknown): MediaFeatures {
  return {
    pickMedia: isRecord(info) && info.canPickMedia === true,
    saveImage: isRecord(info) && info.canSaveImage === true,
  }
}

export function isComposedVideo(value: unknown): value is ComposedVideo {
  return (
    isRecord(value) &&
    isFileUri(value.uri) &&
    isPositive(value.durationMs) &&
    isPositive(value.width) &&
    isPositive(value.height) &&
    isPositive(value.sizeBytes)
  )
}

/** Las piezas que admiten video: invitación, semana, mes y hazañas. */
export function allowsVideo(kind: PieceKind): boolean {
  return VIDEO_PIECE_KINDS.some((allowed) => allowed === kind)
}

/** Avance del armado como entero de 0 a 100; lo que no es número da 0. */
export function clampPercent(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

function isVideoErrorCode(value: unknown): value is VideoErrorCode {
  return VIDEO_ERROR_CODES.some((code) => code === value)
}

/** Código de un rechazo del plugin. Nunca tira: lo desconocido es `FAILED`. */
export function videoErrorCodeOf(err: unknown): VideoErrorCode {
  if (isRecord(err) || err instanceof Error) {
    const record: Record<string, unknown> = isRecord(err)
      ? err
      : { code: Reflect.get(err, 'code'), message: err.message }
    if (isVideoErrorCode(record.code)) return record.code
    const message = typeof record.message === 'string' ? record.message : ''
    if (/cancel/i.test(message)) return 'CANCELED'
    if (/denied|permission/i.test(message)) return 'PERMISSION'
  }
  return 'FAILED'
}
