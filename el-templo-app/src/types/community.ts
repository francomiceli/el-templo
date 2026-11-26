/**
 * Fase 214: tipos de la comunidad (anotados de un horario), la foto de perfil y el
 * detalle privado de Aura. Contratos del servidor (planes 11 a 18).
 */

export type PhotoStatus = 'none' | 'pendiente' | 'aprobada' | 'rechazada'

export type PhotoRejectionReason = 'sin_cara' | 'no_es_propia' | 'contenido' | 'otro'

/** Estado de la foto propia, tal como lo devuelve `GET /auth/me` (campo `photo`). */
export interface MemberPhotoState {
  url: string | null
  status: PhotoStatus
  pendingUrl: string | null
  rejectionReason: PhotoRejectionReason | null
}

export type AttendeesReason = 'ok' | 'sin_plan' | 'oculto'

export interface Attendee {
  firstName: string
  lastInitial: string
  photoUrl: string | null
  photoId: number | null
  aura: number | null
  isMe: boolean
}

export interface SlotAttendees {
  total: number
  canSeeList: boolean
  reason: AttendeesReason
  attendees: Attendee[]
  hiddenCount: number
  viewer: { visible: boolean; noticeSeen: boolean }
}

/**
 * Fase 218: respuesta de `PUT /members/scheduling/attendees/visibility`. `visible` es el campo
 * heredado de la app 1.9; el estado de los tres interruptores sale de los otros cinco.
 */
export interface CommunityVisibilityResponse {
  visible: boolean
  noticeSeen: boolean
  general: boolean
  attendees: boolean
  olimpo: boolean
  olimpoAllowed: boolean
}

/** Cuerpo del PUT: solo el interruptor tocado. Nunca se mezcla con el `visible` heredado. */
export type CommunityVisibilityChange = { general?: boolean; attendees?: boolean; olimpo?: boolean }

/** Cara de la fila "N anotados" de la Reservas: lo mínimo para dibujar el círculo. */
export interface DayFace {
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
  isMe: boolean
}

/** `GET /members/scheduling/day-attendees`: hasta 4 caras por horario del día de una sede. */
export interface DayAttendees {
  canSeeFaces: boolean
  slots: Array<{ scheduleId: number; total: number; faces: DayFace[] }>
}

export interface AuraMovement {
  id: number
  amount: number
  label: string
  createdAt: string
}

export interface AuraMovementsPage {
  earned: number
  movements: AuraMovement[]
  nextBefore: number | null
}
