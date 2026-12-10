import { api } from 'src/boot/axios'
import type { InvitationPiece } from 'src/utils/invitation-piece'

// Fase 224 (plan 10): cliente de las dos rutas públicas de la invitación (contrato en
// `224-05-SUMMARY.md`), sin sesión. El `api` de la app puede mandar el token si hay sesión y el
// servidor lo ignora. La app llama sin el prefijo `/api`, igual que el resto de los stores.
//
// Estas funciones NO atrapan errores: decide quien llama (contar una apertura nunca puede frenar
// la página; la consulta sí tiene que mostrar el error). D-03 y D-15: la pieza solo se registra y
// ningún pedido lleva datos del visitante.

export type PublicInvitation =
  | {
      status: 'ok'
      inviterFirstName: string
      branchLabel: string | null
      accesses: number | null
    }
  | { status: 'unavailable'; inviterFirstName: string; branchLabel: string | null }
  | { status: 'not_found' }

/** `GET /public/invitations/:code`. */
export async function fetchPublicInvitation(code: string): Promise<PublicInvitation> {
  const { data } = await api.get<PublicInvitation>(
    `/public/invitations/${encodeURIComponent(code)}`,
  )
  return data
}

/** `POST /public/invitations/:code/opens`. Sin pieza manda el cuerpo vacío. */
export async function postInvitationOpen(
  code: string,
  piece: InvitationPiece | null,
): Promise<void> {
  const body = piece ? { kind: piece.kind, ref: piece.ref } : {}
  await api.post(`/public/invitations/${encodeURIComponent(code)}/opens`, body)
}
