// deploy: el push de la fase 229 (a297cb4d5) murió en CI por dos tests de la API, este fuerza el build de la app (2026-12-21)
import { api } from 'src/boot/axios'
import type { PieceKey, ShareContext } from './types'

// Fase 223 (plan 11): cliente de las dos rutas del alumno para compartir (contrato en
// `223-06-SUMMARY.md`). La app llama sin el prefijo `/api`, igual que el resto de los stores.
//
// Estas funciones NO atrapan errores: decide quien llama. Registrar un evento nunca puede frenar
// al alumno (quien llama lo traga y lo loguea), salvo `presented`, que sí se reintenta.
//
// D-13: ningún pedido de este archivo lleva la foto. Los cuerpos son solo tipo de pieza, `ref`,
// evento, la app de destino y, al compartir, CON QUÉ salió la pieza (`ShareLook`): una etiqueta
// («foto», «video» o «fondo de El Templo» y cuál), nunca la imagen ni el video.

export type ShareEventName = 'presented' | 'opened' | 'shared' | 'shared_result'

/** Respuesta de `POST /members/share/events`: el Aura acreditada en ESTA llamada. */
export interface ShareEventResult {
  auraAwarded: number
}

/** Con qué salió la pieza: un fondo de El Templo, una foto propia o un video propio. */
export type ShareMedia = 'none' | 'photo' | 'video'

/**
 * Lo que la app le cuenta al servidor del aspecto de la pieza compartida, para los informes
 * (2026-12-21: no había forma de saber si alguien usó su foto). `background` es el fondo elegido
 * y solo viaja con `media: 'none'`.
 */
export interface ShareLook {
  media: ShareMedia
  background?: string | null
}

/** Largo máximo del fondo y caracteres que acepta el servidor (`^[a-z0-9_-]+$`). */
const BACKGROUND_MAX_LENGTH = 20
const BACKGROUND_PATTERN = /^[a-z0-9_-]+$/

/** Largo máximo de `target` que acepta el servidor. */
const TARGET_MAX_LENGTH = 100

/**
 * Deja `target` listo para el servidor: recortado a 100 y solo `[A-Za-z0-9._:-]`. `null` si no hay
 * nada que mandar (no es un string, o queda vacío después de limpiarlo).
 */
export function cleanShareTarget(target: unknown): string | null {
  if (typeof target !== 'string') return null
  const cleaned = target
    .trim()
    .slice(0, TARGET_MAX_LENGTH)
    .replace(/[^A-Za-z0-9._:-]/g, '')
  return cleaned === '' ? null : cleaned
}

/** `GET /members/share/context`. Sin pieza pide el contexto "de invitación" (sin `kind` ni `ref`). */
export async function fetchShareContext(key: PieceKey | null): Promise<ShareContext> {
  const params = key ? { kind: key.kind, ref: key.ref } : undefined
  const { data } = await api.get<ShareContext>('/members/share/context', { params })
  return data
}

/**
 * El fondo tal como lo acepta el servidor, o `null` si no hay nada válido que mandar. Un fondo
 * raro no puede hacer que el servidor rechace el compartido (un 400 dejaría al alumno sin Aura).
 */
export function cleanShareBackground(background: unknown): string | null {
  if (typeof background !== 'string') return null
  if (background.length > BACKGROUND_MAX_LENGTH) return null
  return BACKGROUND_PATTERN.test(background) ? background : null
}

interface ShareEventBody {
  kind: PieceKey['kind']
  ref: number
  event: ShareEventName
  target?: string
  media?: ShareMedia
  background?: string
}

/**
 * `POST /members/share/events`. `target` se manda solo si queda algo después de limpiarlo. `look`
 * solo viaja con `shared` (el servidor lo ignora en los demás eventos) y el fondo solo sin foto ni
 * video.
 */
export async function postShareEvent(
  key: PieceKey,
  event: ShareEventName,
  target?: string | null,
  look?: ShareLook | null,
): Promise<ShareEventResult> {
  const body: ShareEventBody = {
    kind: key.kind,
    ref: key.ref,
    event,
  }
  const cleaned = cleanShareTarget(target)
  if (cleaned !== null) body.target = cleaned
  if (look && event === 'shared') {
    body.media = look.media
    const background = look.media === 'none' ? cleanShareBackground(look.background) : null
    if (background !== null) body.background = background
  }
  const { data } = await api.post<ShareEventResult>('/members/share/events', body)
  return data
}
