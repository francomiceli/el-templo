/**
 * Espejo de el-templo-api/src/modules/encuentros/schemas.ts (fase 219).
 * Contrato de `/api/members/encuentros`: los nombres de campo son los del servidor.
 */

export type EncuentroMode = 'asisto' | 'reservable'

export type ChangedField = 'fecha' | 'hora' | 'lugar'

export type ListReason = 'ok' | 'sin_plan' | 'oculto'

/** Códigos de error con los que responde la API del alumno (`response.data.code`). */
export type EncuentroErrorCode =
  | 'ENCUENTRO_NO_ENCONTRADO'
  | 'ENCUENTRO_NO_HABILITADO'
  | 'ENCUENTRO_EMPEZADO'
  | 'ENCUENTRO_LLENO'
  | 'ENCUENTRO_CANCELADO'
  | 'ENCUENTRO_RESERVABLE'

export interface MemberEncuentroFace {
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
  photoId: number | null
  isMe: boolean
}

/** Otra fecha del mismo grupo (no incluye la que se está mirando). */
export interface EncuentroOtherDate {
  id: number
  date: string
  startTime: string
  status: 'activo' | 'cancelado'
  viewerState: 'none' | 'asiste' | 'espera'
  full: boolean
}

export interface MemberEncuentro {
  id: number
  groupId: number
  /** Fechas activas del grupo. */
  groupSize: number
  title: string
  description: string
  whatToBring: string | null
  /** Enlace externo (solo https; la app lo vuelve a controlar) y el texto de su botón. */
  linkUrl: string | null
  linkLabel: string | null
  /** true: el botón del enlace se dibuja oscuro ("destacado"). Lo elige el admin (migración 0372). */
  linkPremium: boolean
  /**
   * true: el botón del enlace ocupa el lugar de "Quiero ir" y, al tocarlo, abre el enlace y anota (migración 0378).
   * Una API vieja no lo manda: se trata como false.
   */
  linkReplacesGoing: boolean
  /**
   * Texto propio del botón de anotarse (migración 0379). null: "Quiero ir". Una API vieja no lo manda: se
   * trata como null.
   */
  goingLabel: string | null
  /** false: se ven las caras y "en lista" sin el número. Con cupo el servidor manda siempre true. */
  showGoingCount: boolean
  cover: { kind: 'dibujo' | 'foto'; key: string | null; url: string | null }
  /** "YYYY-MM-DD" en la zona de la sede. */
  date: string
  /** "HH:MM". */
  startTime: string
  arrivalTime: string | null
  timezone: string
  place: {
    branchId: number | null
    name: string
    address: string | null
    previousName: string | null
  }
  mode: EncuentroMode
  scheduleId: number | null
  /** 0 en un reservable. */
  auraAmount: number
  whoCanJoin: 'activos' | 'todos'
  capacity: number | null
  goingCount: number
  waitlistCount: number
  status: 'activo' | 'cancelado'
  started: boolean
  /** Solo si quien mira tiene inscripción viva y el encuentro no empezó. */
  change: { fields: ChangedField[]; at: string } | null
  viewer: {
    state: 'none' | 'asiste' | 'espera' | 'reservado'
    waitlistPosition: number | null
    eligible: boolean
    /** Aura vigente de su inscripción viva. */
    auraEarned: number
    /** Aparece en la lista de anotados. */
    visible: boolean
    canSeeList: boolean
    listReason: ListReason
  }
  /** Hasta 6; vacío si quien mira no puede ver la lista. */
  faces: MemberEncuentroFace[]
  /** Un reservable a más de 31 días no tiene lista todavía. */
  listAvailable: boolean
  otherDates: EncuentroOtherDate[]
}

export interface EncuentroAttendee {
  firstName: string
  lastInitial: string | null
  photoUrl: string | null
  photoId: number | null
  aura: number | null
  isMe: boolean
}

export interface EncuentroAttendeesView {
  total: number
  canSeeList: boolean
  reason: ListReason
  attendees: EncuentroAttendee[]
  hiddenCount: number
  viewer: { visible: boolean; noticeSeen: boolean }
  capacity: number | null
  waitlistCount: number
  title: string
  date: string
}

export interface AttendResult {
  state: 'asiste' | 'espera'
  waitlistPosition: number | null
  auraAwarded: number
  goingCount: number
  waitlistCount: number
}

export interface LeaveResult {
  auraRemoved: number
  goingCount: number
  waitlistCount: number
}
