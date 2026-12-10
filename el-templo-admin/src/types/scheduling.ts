/**
 * Scheduling types for the admin app.
 * Mirrors the API types from el-templo-api/src/modules/scheduling/types.ts.
 */
import type { RosterInvitation } from './attendance';
import type { AccionablesView } from './accionables';

export type BookingStatus =
  | 'reservado'
  | 'qr_escaneado'
  | 'confirmado'
  | 'cancelado'
  | 'lista_espera'
  | 'no_show';
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6;

export interface ActivityRecord {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  /**
   * Per-activity capacity cap. `null` = inherits the branch's maxCapacity.
   * Mirrors the API (phase 155-02).
   */
  maxCapacity: number | null;
  /**
   * Actividad especial (requiere pase). Cuando es `true`, la reserva desde la
   * member app queda gateada por una suscripción `planCategory='especial'`
   * (enforcement server-side, fase 161). Mirrors the API (phase 161-05).
   */
  isSpecial: boolean;
  /**
   * Línea del pase especial: solo la habilita un pase de la misma línea.
   * `null` = "Actividades con Aura". Siempre `null` si no es especial.
   */
  specialLine: string | null;
  /**
   * Minutos antes del inicio en que cierra la reserva desde la app.
   * `null` = default global (5). Mirrors the API (migración 0326).
   */
  bookingCloseMinutes: number | null;
  /**
   * Minutos antes del inicio en que el socio ya no puede cancelar.
   * `null` = default global (20). Mirrors the API (migración 0326).
   */
  cancelCloseMinutes: number | null;
  /**
   * Aura que acredita el presente en una clase de esta actividad.
   * `null` = la de su categoría (especial 10, regular 5). 0 = no da Aura.
   * Mirrors the API (migración 0358).
   */
  auraAmount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleSlot {
  id: number;
  branchId: number;
  branchName: string;
  activityId: number;
  activityName: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
  /** Admin-provided reason shown to members when the slot is deactivated. */
  inactiveReason: string | null;
  /**
   * ISO timestamp of the last deactivation. Used by the SlotDetailDialog to
   * scope "bookings that will be restored" to the deactivation window.
   */
  deactivatedAt: string | null;
  /**
   * Horario eliminado (YYYY-MM-DD): primera fecha en que deja de existir.
   * `null` = no eliminado. La grilla no trae el slot desde esa fecha; antes
   * se pinta como eliminado (no como cancelado) y sin cancelar/reactivar.
   */
  deletedFrom: string | null;
  /** Línea del pase especial de la actividad (`null` = Aura / regular). */
  specialLine: string | null;
  /**
   * Profe propio del horario. Pisa al profe del turno del roster solo para
   * este horario. `null` = hereda el turno.
   */
  coachUserId: number | null;
}

/**
 * Response from PUT /admin/scheduling/schedules/:id/toggle.
 *
 * - On deactivate: `cancelledBookings` reports how many future
 *   'reservado'/'lista_espera' bookings the API auto-cancelled.
 * - On reactivate: `restoredBookings` reports how many bookings cancelled
 *   during the deactivation window were restored to 'reservado'.
 */
export interface ToggleScheduleResponse extends ScheduleSlot {
  cancelledBookings: number;
  restoredBookings: number;
}

export interface WeeklySlotView extends ScheduleSlot {
  bookedCount: number;
  trialCount: number;
  maxCapacity: number;
  isFull: boolean;
  isHoliday: boolean;
  /**
   * Per-date cancellation: the recurring slot was cancelled for THIS week's
   * date only (schedule_exceptions). The cell renders "cancelada" without
   * marking the template inactive.
   */
  cancelledForDate: boolean;
  exceptionReason: string | null;
  /** Nombre efectivo del profe: el propio del horario si tiene, si no el del turno. */
  coachFirstName: string | null;
  /** `true` cuando `coachFirstName` sale del profe propio del horario (`coachUserId`). */
  coachOverride: boolean;
}

/** Phase 102-06: coach-facing trial list response, grouped by branch. */
export interface TrialListItem {
  bookingId: number;
  userId: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  scheduleId: number;
  startTime: string;
  endTime: string;
  activityName: string;
  status: string;
}

export interface TrialListBranchGroup {
  branchId: number;
  branchName: string;
  trials: TrialListItem[];
}

export interface TrialListResponse {
  date: string;
  shift: 'TM' | 'TT' | 'all';
  groups: TrialListBranchGroup[];
}

export interface BookingRecord {
  id: number;
  memberId: number;
  memberName: string;
  scheduleId: number;
  activityName: string;
  dayOfWeek: number;
  startTime: string;
  bookingDate: string;
  status: BookingStatus;
  waitlistPosition: number | null;
  bookedAt: string;
  cancelledAt: string | null;
  isTrial: boolean;
  segment: string | null;
  // Phase 136 D-06/D-12: tenure label (Antigüedad) replaces the avatar chip
  // in Horarios. Computed on the fly from users.createdAt.
  seniority: 'nuevo' | '1-3m' | '3-6m' | '6m+' | null;
  // Active/paused subscription end date (YYYY-MM-DD) for the Vencimiento pill.
  endDate: string | null;
  // 2026-09-26 (feat/admin-sede-visitantes): sede DE ORIGEN del socio
  // reservado — null cuando coincide con la fuente del lookup (ver el
  // docblock del mismo campo en el backend, scheduling/types.ts).
  memberBranchId: number | null;
  memberBranchName: string | null;
  // Fase 204 D-10: 'wellhub' para reservas Wellhub.
  source?: string | null;
  // Invitado que todavía no compró (etiqueta "Invitación" del profe). Solo lo trae el detalle
  // de una clase (`GET /schedules/:id/detail`); en el resto de las respuestas no viene.
  invitation?: RosterInvitation | null;
  /** Aura ganada del alumno (roster de Horarios); null si es 0 o si el gimnasio no tiene Aura. */
  aura?: number | null;
  /** Foto del alumno para el staff; solo la trae el detalle de una clase. Null sin foto. */
  photoUrl?: string | null;
}

export interface HolidayRecord {
  id: number;
  country: string;
  date: string;
  name: string;
}

/**
 * Phase 113: payload returned by the backend on a 409 cascade-block when the
 * admin tries to deactivate an activity that still has active schedules
 * referencing it. Each entry is enough for the admin UI to render an
 * actionable toast: "Lun 10:00-11:00 (Constitución)".
 */
export interface AffectedScheduleRef {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  branchName: string;
}

export interface SlotDetailView {
  schedule: ScheduleSlot;
  date: string;
  bookings: BookingRecord[];
  maxCapacity: number;
  /** Per-date cancellation state for exactly this date. */
  cancelledForDate: boolean;
  exceptionReason: string | null;
  /** Restore cutoff: bookings with cancelledAt >= this will be restored. */
  exceptionCreatedAt: string | null;
  /** Fase 222 (D-03): grupos de accionables de la clase, armados por la API. */
  accionables?: AccionablesView | null;
}

export const DAY_LABELS: Record<DayOfWeek, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
};

export const DAY_SHORT_LABELS: Record<DayOfWeek, string> = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mie',
  4: 'Jue',
  5: 'Vie',
  6: 'Sab',
};

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  reservado: 'Reservado',
  qr_escaneado: 'QR Escaneado',
  confirmado: 'Confirmado',
  lista_espera: 'En espera',
  cancelado: 'Cancelado',
  no_show: 'No asistio',
};

export const BOOKING_STATUS_COLORS: Record<BookingStatus, string> = {
  reservado: 'primary',
  qr_escaneado: 'info',
  confirmado: 'positive',
  lista_espera: 'warning',
  cancelado: 'grey',
  no_show: 'negative',
};
