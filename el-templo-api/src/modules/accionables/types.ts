/**
 * Accionables del profe (fase 222): contrato de tipos.
 *
 * Los grupos de accionables los arma la API (DP-1), una sola vez para las dos
 * vistas del diálogo de la clase; el admin solo los dibuja y agrega "El resto".
 *
 * - D-01: un alumno puede estar en más de un grupo.
 * - D-02: orden fijo de los grupos (`ACCIONABLE_GROUP_KEYS`); los vacíos no se mandan.
 * - D-04: el grupo "molestia" solo existe para los roles que ven el registro del día
 *   (`checkInRows: null` = el rol no lo ve).
 * - D-19: en cada grupo se ve solo el dato de ese grupo (`AccionableGroupMember.detail`).
 */

/** D-02: orden fijo de los grupos. */
export const ACCIONABLE_GROUP_KEYS = [
  "prueba",
  "celebrar",
  "nuevo",
  "vuelve",
  "molestia",
] as const;
export type AccionableGroupKey = (typeof ACCIONABLE_GROUP_KEYS)[number];

/** Se dibuja "<strong>lead</strong>, body" (DP-12). */
export interface AccionableBullet {
  lead: string;
  body: string;
}

/** Texto de un grupo: una línea de contexto y siempre 3 viñetas (D-11). */
export interface AccionableText {
  context: string;
  bullets: AccionableBullet[];
}

export interface AccionableGroupMember {
  memberId: number;
  detail: string | null;
}

export interface AccionableGroupView {
  key: AccionableGroupKey;
  title: string;
  context: string;
  bullets: AccionableBullet[];
  /** Nunca vacío: los grupos vacíos no se mandan. */
  members: AccionableGroupMember[];
}

/** Grupos en el orden de D-02. */
export interface AccionablesView {
  groups: AccionableGroupView[];
  /** Título del bloque de los alumnos sin grupo (editable por gimnasio). */
  restTitle: string;
}

/** El título del bloque sin grupo para la pantalla de gerencia. */
export interface AccionableRestTitleItem {
  /** Vigente. */
  text: string;
  /** `DEFAULT_REST_TITLE`. */
  defaultText: string;
  /** true = hay fila en tenant_settings. */
  isCustom: boolean;
}

export interface AccionableTextItem {
  key: AccionableGroupKey;
  title: string;
  /** Vigente, con el nombre del gimnasio ya puesto. */
  text: AccionableText;
  /** El de D-11, con el nombre del gimnasio ya puesto. */
  defaultText: AccionableText;
  /** true = hay fila en tenant_settings. */
  isCustom: boolean;
}

export interface AccionableQuestionnaire {
  ageRange: string | null;
  trainingBackground: string | null;
  painPoint: string | null;
  trainingFrequency: string | null;
}

export interface AccionableCheckInRow {
  /** YYYY-MM-DD */
  date: string;
  questionType: "energy" | "sleep" | "soreness";
  value: string;
  bodyArea: string | null;
}

/**
 * Invitación vigente del alumno (programa de Invitaciones): la misma marca "Invitación · 1/3" del
 * roster (`InvitationRosterTag`). `used`/`budget` en null = vínculo heredado sin contador de accesos.
 */
export interface AccionableInvitation {
  used: number | null;
  budget: number | null;
}

export interface AccionableMemberFacts {
  memberId: number;
  /** La reserva de ESTA clase es is_trial. */
  isTrial: boolean;
  /** Invitado que todavía no compró (misma fuente que la marca del roster); null = no lo es. */
  invitation: AccionableInvitation | null;
  /** `users.role === 'member'`: un alumno de verdad (no una cuenta de coach, recepción o gestión). */
  isMemberRole: boolean;
  /** YYYY-MM-DD */
  dateOfBirth: string | null;
  /** YYYY-MM-DD (toUtcDateStr de users.createdAt). */
  createdAt: string | null;
  questionnaire: AccionableQuestionnaire | null;
  /** Reservas is_trial anteriores a la clase, no canceladas (DP-7). */
  priorTrialCount: number;
  /** DP-5: la menor entre la primera paga y la primera asistencia Wellhub. */
  firstStartDate: string | null;
  /** Asistencias en [firstStartDate, classDate) sin las de prueba (DP-5). */
  classesSinceStart: number;
  /** 222.1 D-13: capítulos de Tu camino leídos (0 a 7, 7 = terminó); null = no es elegible a la tarjeta. */
  comienzoReadCount: number | null;
  /** MAX(session_date) < classDate. */
  previousAttendanceDate: string | null;
  /** null = el rol no ve el registro (D-04); ventana de DP-3. */
  checkInRows: AccionableCheckInRow[] | null;
}

export interface AccionablesContext {
  classDate: string;
  /** min(classDate, hoy en la sede) (DP-3). */
  referenceDate: string;
  /** classDate === hoy. */
  isClassToday: boolean;
  /** classDate > hoy. */
  isFutureClass: boolean;
  gymName: string;
}
