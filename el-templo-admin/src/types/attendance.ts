/**
 * Attendance types for admin UI.
 * Matches the AttendanceRecord shape from the attendance API.
 */
import type { DayCheckIn } from './checkin-roster';

export type AttendanceStatus = 'confirmado';
export type AttendanceSource = 'qr' | 'manual' | 'wellhub' | 'wellhub_manual';

export interface AttendanceRecord {
  id: number;
  memberId: number;
  memberName: string;
  branchId: number;
  branchName: string;
  checkedInAt: string;
  status: AttendanceStatus;
  source: AttendanceSource;
}

export const statusLabels: Record<AttendanceStatus, string> = {
  confirmado: 'Confirmado',
};

export const statusColors: Record<AttendanceStatus, string> = {
  confirmado: 'positive',
};

export const sourceLabels: Record<AttendanceSource, string> = {
  qr: 'QR',
  manual: 'Manual',
  wellhub: 'Wellhub',
  wellhub_manual: 'Wellhub (a mano)',
};

/**
 * Invitado que todavía no compró un plan (programa de Invitaciones): la etiqueta
 * "Invitación · 2/3" del profe. Los contadores son null en un vínculo heredado sin accesos.
 */
export interface RosterInvitation {
  accessesUsed: number | null;
  accessesBudget: number | null;
}

/**
 * Slot attendance item from GET /admin/attendance/slot/:scheduleId/:date
 */
export interface SlotAttendanceItem {
  memberId: number;
  memberName: string;
  bookingId: number | null;
  bookingStatus: string | null;
  attendanceId: number | null;
  checkedInAt: string | null;
  // Fase 204 D-10: origen de la reserva o visita.
  source: AttendanceSource | null;
  isWellhub: boolean;
  segment: string | null;
  // Phase 136 D-06/D-12: tenure label (Antigüedad) replaces the avatar chip
  // in Horarios. Computed on the fly from users.createdAt.
  seniority: 'nuevo' | '1-3m' | '3-6m' | '6m+' | null;
  // Active/paused subscription end date (YYYY-MM-DD) for the Vencimiento pill.
  endDate: string | null;
  // Aniversario de permanencia: frase lista ("Cumple 1 año en El Templo") o
  // null. Aparece el día del hito o en la próxima clase si cayó en falta.
  anniversaryLabel: string | null;
  // Cumpleaños: frase lista ("Cumple 30 años") si la clase cae el día del
  // cumpleaños del alumno, null si no o si no cargó fecha de nacimiento.
  birthdayLabel: string | null;
  // Registro del día del alumno (cómo llegó a la clase). Sólo lo completa el
  // server para coach + admin/dueño; null para gestión/recepción.
  checkIn: DayCheckIn | null;
  // Fase 215 (D-15): regalo de Aura del profe. `null` o ausente = quien mira no
  // regala como profe (dueño, admin, recepción): la fila no muestra nada.
  gift?: SlotAttendanceGift | null;
  // Invitado que todavía no compró (etiqueta "Invitación"); null para el resto.
  invitation: RosterInvitation | null;
  /** Aura ganada del alumno; null si es 0 o si el gimnasio no tiene Aura. */
  aura?: number | null;
  /** Foto del alumno para el staff (la de la ficha o la propia aprobada); null sin foto. */
  photoUrl?: string | null;
}

export type SlotGiftState = 'disponible' | 'dado' | 'anulado' | 'no_participa';

export interface SlotAttendanceGift {
  state: SlotGiftState;
  amount: number;
  reason: string | null;
}
