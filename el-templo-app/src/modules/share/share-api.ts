import { api } from 'src/boot/axios'
import type { PieceKey, ShareContext } from './types'

// Fase 223 (plan 11): cliente de las dos rutas del alumno para compartir (contrato en
// `223-06-SUMMARY.md`). La app llama sin el prefijo `/api`, igual que el resto de los stores.
//
// Estas funciones NO atrapan errores: decide quien llama. Registrar un evento nunca puede frenar
// al alumno (quien llama lo traga y lo loguea), salvo `presented`, que sí se reintenta.
//
// D-13: ningún pedido de este archivo lleva la foto. Los cuerpos son solo tipo de pieza, `ref`,
// evento y la app de destino.

export type ShareEventName = 'presented' | 'opened' | 'shared' | 'shared_result'

/** Respuesta de `POST /members/share/events`: el Aura acreditada en ESTA llamada. */
export interface ShareEventResult {
  auraAwarded: number
}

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

/** `POST /members/share/events`. `target` se manda solo si queda algo después de limpiarlo. */
export async function postShareEvent(
  key: PieceKey,
  event: ShareEventName,
  target?: string | null,
): Promise<ShareEventResult> {
  const body: { kind: PieceKey['kind']; ref: number; event: ShareEventName; target?: string } = {
    kind: key.kind,
    ref: key.ref,
    event,
  }
  const cleaned = cleanShareTarget(target)
  if (cleaned !== null) body.target = cleaned
  const { data } = await api.post<ShareEventResult>('/members/share/events', body)
  return data
}
