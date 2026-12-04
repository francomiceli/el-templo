/**
 * Scheduling module types.
 */

import type { MemberSeniority } from "../shared/date-utils";
import type { InvitationRosterTag } from "../referrals/invitation-roster-tag";
import type { AccionablesView } from "../accionables/types";

// Re-exported so consumers of the slot endpoints can reference the tenure
// union from the scheduling contract (Phase 136 D-06).
export type { MemberSeniority };

export type BookingStatus =
  | "reservado"
  | "qr_escaneado"
  | "confirmado"
  | "cancelado"
  | "lista_espera"
  | "no_show";
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6; // Mon-Sat (ISO)

export interface ActivityRecord {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  // D-08 (HOR-03): cupo por actividad. NULL = hereda branch.max_capacity.
  maxCapacity: number | null;
  // ACT-01 (fase 161): flag de gating del pase "Actividades con Aura".
  isSpecial: boolean;
  /**
   * Línea del pase especial (2026-09-29): solo la habilita un pase de la misma
   * línea. NULL = "Actividades con Aura". Siempre NULL si no es especial.
   */
  specialLine: string | null;
  /**
   * Cortes por actividad (0326), en minutos antes del inicio. NULL = default
   * global (5 para reservar, 20 para cancelar — ver booking-constants.ts).
   */
  bookingCloseMinutes: number | null;
  cancelCloseMinutes: number | null;
  /**
   * Aura que acredita el presente en una clase de esta actividad (0358).
   * NULL = la de su categoría (especial 10, regular 5, ver aura/amounts.ts).
   * 0 = no da Aura.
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
  /** Admin-provided reason shown to members when reservation is rejected. */
  inactiveReason: string | null;
  /**
   * Timestamp of the last deactivation. Set when toggling off, cleared on
   * toggle on. Null on schedules that were never deactivated. Surfaced
   * (ISO string) so the admin UI can scope "bookings that will be
   * restored" to the deactivation window.
   */
  deactivatedAt: string | null;
  /**
   * Horario eliminado (schedules.deleted_from, YYYY-MM-DD): primera fecha en
   * que deja de existir. NULL = no eliminado. La grilla de admin no trae el
   * slot desde esa fecha, y en semanas anteriores el admin lo pinta como
   * eliminado (no como cancelado) y sin acciones de cancelar/reactivar.
   */
  deletedFrom: string | null;
  /** Categoría de la actividad del slot (activities.is_special). */
  isSpecial: boolean;
  /** Línea del pase especial de la actividad (NULL = Aura / regular). */
  specialLine: string | null;
  /**
   * Profe propio del horario (schedules.coach_user_id, 2026-09-29). Pisa al
   * profe del turno del roster solo para este horario. NULL = hereda el turno.
   */
  coachUserId: number | null;
}

export interface WeeklySlotView extends ScheduleSlot {
  bookedCount: number;
  trialCount: number;
  /**
   * Cupos de Sesión de Prueba que quedan en el turno (tope propio de 3,
   * separado del cupo general de la clase / `maxCapacity`). La app lo usa para
   * la disponibilidad del modo prueba de freemium. `max(0, 3 - trialCount)`.
   */
  trialSpotsRemaining: number;
  maxCapacity: number;
  isFull: boolean;
  isHoliday: boolean;
  /**
   * Per-date cancellation (schedule_exceptions): the slot exists every week
   * but was cancelled for THIS week's date. Member grids never carry it
   * (the slot-date is filtered out server-side); admin grids flag it so the
   * cell can render "cancelada" and offer restore.
   */
  cancelledForDate: boolean;
  exceptionReason: string | null;
  unconfirmedAttendance: number;
  /** Phase 162 (APP-01): actividad especial (activities.is_special) — el app pinta el badge. */
  isSpecial: boolean;
  /**
   * Fase 180 Plan 10 (RES-05, D-23): descripción que corresponde a la
   * etiqueta MOSTRADA (`activityName`), no necesariamente a
   * `activities.description` de la fila real — ver label-descriptions.ts.
   * `null` = sin copy cargado (el cliente no muestra el affordance de tap).
   */
  activityDescription: string | null;
  /**
   * App 1.7.9 (reservas: profe por turno): nombre de pila del profe
   * atribuido a este slot para la semana pedida, resuelto por
   * (branchId, dayOfWeek, slot) vía el roster effective-dated
   * (class_coach_assignments — ver ratings/roster-attribution.ts, fuente
   * única de la regla). `null` cuando no hay change-point vigente.
   */
  coachFirstName: string | null;
  /**
   * 2026-09-29: true cuando `coachFirstName` sale del profe propio del
   * horario (`coachUserId`) y no del turno. La app lo usa para no mezclar ese
   * profe en el encabezado del turno y mostrarlo en la tarjeta del horario.
   */
  coachOverride: boolean;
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
  // Phase 102: trial bookings don't consume capacity; admin UI splits
  // "Reservados" from "Sesiones de Prueba" using this flag.
  isTrial: boolean;
  // Attendance label (segment) of the member, surfaced so the admin slot
  // roster can tag each alumno without a second fetch. Null when the member
  // has no profile row / no value yet (<1 mes, sin plan).
  segment: string | null;
  // Phase 136 D-05/D-06/D-12: tenure label computed on the fly from
  // users.createdAt — shown only in Horarios, replacing the avatar chip.
  seniority: MemberSeniority | null;
  // Active/paused subscription end date (YYYY-MM-DD) for the Vencimiento
  // countdown pill. Null when the member has no active/paused subscription.
  endDate: string | null;
  // Categoría de la actividad reservada (activities.is_special). El app la
  // necesita para aplicar la regla diaria por categoría del mismo modo que
  // el server (reserve() 8b): una especial (pase Aura) no choca con una
  // regular del mismo día.
  isSpecial: boolean;
  // Línea del pase especial de la actividad reservada (NULL = Aura/regular):
  // la regla diaria de especiales es por línea (yoga no choca con Aura).
  specialLine: string | null;
  // 2026-09-26 (feat/admin-sede-visitantes): sede DE ORIGEN del socio
  // reservado (`users.branch_id`), para el chip "Visita · <Sede>" del roster
  // admin cuando difiere de la sede del slot. Poblado por `getSlotDetail`
  // (roster); los lookups de UNA reserva puntual (`adminAddBooking`/
  // `adminRemoveBooking`, que no renderizan roster) lo dejan en `null`, mismo
  // criterio que `segment`/`seniority`/`endDate` en ese path.
  memberBranchId: number | null;
  memberBranchName: string | null;
  /**
   * Fase 204 D-10: origen de la reserva. 'wellhub' para reservas Wellhub, null
   * en filas viejas o propias. Opcional: lo setea `getSlotDetail`; el resto de
   * los constructores de BookingRecord lo dejan sin definir.
   */
  source?: string | null;
  /**
   * Invitado que todavía no compró (invitación activa sin convertir y `users.status =
   * 'prueba'`): accesos usados / presupuesto, para la etiqueta del profe en el roster.
   * `null` para cualquier otro alumno. Opcional: lo setea `getSlotDetail`; el resto de los
   * constructores de BookingRecord lo dejan sin definir.
   */
  invitation?: InvitationRosterTag | null;
  /**
   * Aura ganada del alumno, para el profe en el roster de Horarios. `null` si es 0 o si el
   * gimnasio no tiene `templo-gamification`. Opcional: solo lo setea `getSlotDetail`.
   */
  aura?: number | null;
}

/**
 * Fase 199 (D-03/D-04/D-06): solo my-bookings. Sede de la CLASE
 * (`schedules.branch_id`), no la de origen del socio. Hereda `isSpecial` /
 * `specialLine` de BookingRecord: la app los usa para la regla de una
 * asistencia por día POR CATEGORÍA (espejo de `sameActivityKindSql`).
 */
export interface MyBookingRecord extends BookingRecord {
  branchId: number;
  branchName: string;
  /** Zona de la sede de la clase; nunca vacía (fallback DEFAULT_TENANT_TIMEZONE). */
  branchTimezone: string;
  /** ISO de la asistencia registrada para ESA clase y fecha, o null. */
  checkedInAt: string | null;
}

export interface HolidayRecord {
  id: number;
  country: string;
  date: string;
  name: string;
}

export interface AttendanceWeekRecord {
  id: number;
  scheduleId: number;
  activityName: string;
  dayOfWeek: number;
  startTime: string;
  checkedInAt: string;
  status: "confirmado";
}

export interface SlotDetailView {
  schedule: ScheduleSlot;
  date: string;
  bookings: BookingRecord[];
  members: SlotMemberView[];
  maxCapacity: number;
  /** Per-date cancellation state for exactly this date. */
  cancelledForDate: boolean;
  exceptionReason: string | null;
  /**
   * ISO timestamp of the exception creation — restore cutoff. The admin UI
   * lists bookings with cancelledAt >= this value as "se restaurarán".
   */
  exceptionCreatedAt: string | null;
  /** Fase 222: grupos de accionables del profe (siempre presente, grupos vacíos no). */
  accionables: AccionablesView;
}

export type SlotMemberStatus = "reservado" | "qr_escaneado" | "confirmado";

export interface SlotMemberView {
  memberId: number;
  memberName: string;
  bookingId: number | null;
  attendanceId: number | null;
  status: SlotMemberStatus;
  bookingStatus: BookingStatus | null;
}

/**
 * Phase 113 (D-13): when an admin tries to deactivate an activity that has
 * active schedules pointing to it, the API returns a 409 with this list so
 * the UI can show "cambiá la activity de los siguientes horarios antes de
 * desactivarla".
 */
export interface AffectedScheduleRef {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  branchName: string;
}
