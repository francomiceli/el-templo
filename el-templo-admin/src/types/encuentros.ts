/**
 * Tipos del admin de encuentros (fase 219, D-24).
 *
 * Espejo de el-templo-api/src/modules/encuentros/schemas.ts (fase 219): mismos nombres de campos.
 * Cuando el contrato cambia allá, se cambia acá.
 */

export type EncuentroMode = 'asisto' | 'reservable';

export type WhoCanJoin = 'activos' | 'todos';

export type CoverKind = 'dibujo' | 'foto';

export type EncuentroStatus = 'activo' | 'cancelado';

/** Fila del calendario (`GET /admin/encuentros?from&to`). */
export interface AdminEncuentroSummary {
  id: number;
  groupId: number;
  /** Fechas activas del grupo. */
  groupSize: number;
  title: string;
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM. */
  startTime: string;
  mode: EncuentroMode;
  status: EncuentroStatus;
  capacity: number | null;
  goingCount: number;
  waitlistCount: number;
  placeLabel: string;
  scheduleId: number | null;
}

export interface AdminEncuentroDetail extends AdminEncuentroSummary {
  description: string;
  whatToBring: string | null;
  /** Enlace externo (solo https) y texto de su botón. */
  linkUrl: string | null;
  linkLabel: string | null;
  /** true: el botón del enlace se ve oscuro ("destacado"). */
  linkPremium: boolean;
  /** true: el botón del enlace va en el lugar de "Quiero ir" y, al tocarlo, abre el enlace y anota. */
  linkReplacesGoing: boolean;
  /** Texto propio del botón de anotarse (migración 0379). null: "Quiero ir". */
  goingLabel: string | null;
  /** false: los alumnos ven las caras y "en lista" sin el número. Con cupo siempre true. */
  showGoingCount: boolean;
  coverKind: CoverKind;
  coverKey: string | null;
  coverUrl: string | null;
  arrivalTime: string | null;
  placeBranchId: number | null;
  placeName: string | null;
  placeAddress: string | null;
  /**
   * Fase 221 (D-22): las sedes convocadas ya no existen. La API sigue mandando el campo por
   * compatibilidad con una pestaña vieja y el panel no lo usa.
   */
  scopeBranchIds?: number[];
  /** País del encuentro (AR o ES): lo ven y se anotan los alumnos de todas las sedes de ese país. */
  country: string;
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  notifyOnPublish: boolean;
  /** Textos propios de los avisos del grupo (mig 0374); `null` = texto automático. */
  publishPushTitle: string | null;
  publishPushBody: string | null;
  lastCallPushTitle: string | null;
  lastCallPushBody: string | null;
  reminderPushTitle: string | null;
  reminderPushBody: string | null;
  /** Mig 0380: cambio, cancelación y "conseguiste lugar" (`null` = texto automático). */
  changePushTitle: string | null;
  changePushBody: string | null;
  cancelPushTitle: string | null;
  cancelPushBody: string | null;
  promotedPushTitle: string | null;
  promotedPushBody: string | null;
  timezone: string;
  groupDates: Array<{ id: number; date: string; status: EncuentroStatus }>;
  /** 1..6 del horario en reservables (lunes a sábado), null en "Asisto" (DP-46). */
  scheduleDayOfWeek: number | null;
}

export interface CreateEncuentroBody {
  title: string;
  description: string;
  whatToBring?: string | null;
  /** Opcional, solo https, hasta 500. */
  linkUrl?: string | null;
  /** Opcional, hasta 40. Vacío: el alumno ve "Comprar entradas". */
  linkLabel?: string | null;
  /** Botón del enlace destacado (oscuro). Por defecto false: claro. */
  linkPremium?: boolean;
  /** El botón del enlace ocupa el lugar de "Quiero ir" (abre el enlace y anota). Por defecto false. */
  linkReplacesGoing?: boolean;
  /** Texto del botón de anotarse, hasta 40. Vacío o null: el alumno ve "Quiero ir". Solo en Asisto. */
  goingLabel?: string | null;
  /** Solo sin cupo: con cupo el servidor guarda true. */
  showGoingCount?: boolean;
  mode: EncuentroMode;
  scheduleId?: number | null;
  capacity?: number | null;
  /** 0 a 5. */
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  /** 1 a 6 fechas, YYYY-MM-DD. */
  dates: string[];
  startTime: string;
  arrivalTime?: string | null;
  placeBranchId?: number | null;
  placeName?: string | null;
  placeAddress?: string | null;
  /**
   * Solo con "En otro lugar": en una sede o en un reservable el país sale del lugar y no se manda
   * (fase 221, D-22, Propuesta 22).
   */
  country?: 'AR' | 'ES';
  coverKind: CoverKind;
  coverKey?: string | null;
  coverUrl?: string | null;
  notifyOnPublish: boolean;
  /**
   * Textos propios de los avisos (mig 0374). Sin el campo o en null: texto automático. El servidor guarda
   * NULL el de publicación si no se avisa al publicar y los de último llamado y recordatorio en un reservable.
   */
  publishPushTitle?: string | null;
  publishPushBody?: string | null;
  lastCallPushTitle?: string | null;
  lastCallPushBody?: string | null;
  reminderPushTitle?: string | null;
  reminderPushBody?: string | null;
  changePushTitle?: string | null;
  changePushBody?: string | null;
  cancelPushTitle?: string | null;
  cancelPushBody?: string | null;
  promotedPushTitle?: string | null;
  promotedPushBody?: string | null;
  /** Borrador desde el que se publica: el servidor lo borra en la misma transacción del alta. */
  draftId?: number;
}

/**
 * Lo único que se edita de UNA fecha: modo, horario, Aura y "quién puede anotarse" quedan fijos.
 * El cambio de fecha va como `date` (nunca `dates`). Se manda SOLO lo que cambia.
 */
export type UpdateEncuentroBody = Partial<
  Pick<
    CreateEncuentroBody,
    | 'title'
    | 'description'
    | 'whatToBring'
    | 'linkUrl'
    | 'linkLabel'
    | 'linkPremium'
    | 'linkReplacesGoing'
    | 'goingLabel'
    | 'showGoingCount'
    | 'startTime'
    | 'arrivalTime'
    | 'placeBranchId'
    | 'placeName'
    | 'placeAddress'
    | 'capacity'
    | 'coverKind'
    | 'coverKey'
    | 'coverUrl'
    | 'lastCallPushTitle'
    | 'lastCallPushBody'
    | 'reminderPushTitle'
    | 'reminderPushBody'
    | 'changePushTitle'
    | 'changePushBody'
    | 'cancelPushTitle'
    | 'cancelPushBody'
    | 'promotedPushTitle'
    | 'promotedPushBody'
  >
> & { date?: string };

/** Horario de Reservas que se puede elegir para un encuentro reservable (`GET /admin/encuentros/schedules`). */
export interface ReservableSchedule {
  id: number;
  activityName: string;
  branchId: number;
  branchName: string;
  /** 1 a 6 (lunes a sábado). */
  dayOfWeek: number;
  startTime: string;
  capacity: number;
}

export interface AdminAttendeeGoing {
  userId: number;
  firstName: string;
  lastName: string;
  branchName: string;
  signedAt: string;
  /** Oculto para sus compañeros (solo gerencia lo ve igual). */
  hidden: boolean;
}

export interface AdminAttendeeWaiting {
  userId: number;
  firstName: string;
  lastName: string;
  branchName: string;
  position: number;
}

export interface AdminEncuentroAttendees {
  going: AdminAttendeeGoing[];
  waitlist: AdminAttendeeWaiting[];
}

export interface CreateEncuentroResult {
  groupId: number;
  encuentroIds: number[];
}

export interface AddDatesResult {
  encuentroIds: number[];
}

export interface CancelEncuentroResult {
  id: number;
  status: 'cancelado';
  /** Cuántos avisos se encolaron. */
  notified: number;
}

export interface CoverUploadResult {
  uploadUrl: string;
  publicUrl: string;
}

// ── Borradores del asistente (mig 0374) ──

/** Fila de la sección "Borradores" (`GET /admin/encuentros/borradores`). */
export interface EncuentroDraftListItem {
  id: number;
  /** Título del formulario guardado, o null si todavía no tiene nombre. */
  title: string | null;
  /** ISO. */
  updatedAt: string;
  updatedByName: string | null;
}

/** Un borrador completo (`GET /admin/encuentros/borradores/:id`): `form` es el del asistente, opaco para el servidor. */
export interface EncuentroDraftDetail {
  id: number;
  title: string | null;
  form: Record<string, unknown>;
  updatedAt: string;
}
