/**
 * Reglas puras del paso a paso de encuentros del admin (fase 219, D-24, D-27, D-28, D-29).
 *
 * Sin Quasar, sin axios y sin reloj: "hoy" llega siempre como parámetro (`today`, YYYY-MM-DD, el día
 * local de la sede que calcula quien llama). Los textos salen de `ENCUENTROS_ADMIN_COPY` (D-25).
 *
 * Formatos de fecha: el formulario guarda fechas ISO ("2026-12-19"); `q-date` habla "2026/12/19"
 * (`qdateToIso` / `isoToQdate` convierten). El servidor es la fuente de verdad de todas las reglas: lo
 * de acá es ayuda para no mandar cuerpos que el servidor va a rechazar (T-219-51).
 */

import { ENCUENTROS_ADMIN_COPY as COPY } from 'src/constants/encuentros-copy';
import type {
  AdminEncuentroDetail,
  CoverKind,
  CreateEncuentroBody,
  EncuentroMode,
  ReservableSchedule,
  UpdateEncuentroBody,
  WhoCanJoin,
} from 'src/types/encuentros';

// ── Constantes ──

/** Tope de fechas por grupo (D-29). */
export const MAX_DATES = 6;
export const AURA_MIN = 0;
export const AURA_MAX = 5;
/** D-27: arranca en 1. */
export const AURA_DEFAULT = 1;
export const MAX_CAPACITY = 999;
export const DEFAULT_COVER_KEY = 'luces';
/** Largo máximo del título y del texto propios de un aviso push (los mismos números que la API, mig 0374). */
export const PUSH_TITLE_MAX = 65;
export const PUSH_BODY_MAX = 180;
/** Versión del formulario guardado en un borrador: si el modelo cambia de forma, se sube. */
export const DRAFT_FORM_VERSION = 1;

export interface WizardStepInfo {
  /** 1 a 7. */
  number: number;
  label: string;
  question: string;
  help: string;
}

/** Los 7 pasos en el orden del UI-SPEC: "Cómo se anotan" va segundo (D-28). */
export const WIZARD_STEPS: WizardStepInfo[] = COPY.wizard.steps.map((step, i) => ({
  number: i + 1,
  ...step,
}));

// ── Modelo del formulario ──

/** Países que el panel sabe elegir (los mismos que acepta la API). */
export type EncuentroCountry = 'AR' | 'ES';

export const LINK_URL_MAX = 500;
/** Tope del texto de un botón: el del enlace y el de anotarse (la API acepta hasta 40). */
export const LINK_LABEL_MAX = 40;

export interface WizardForm {
  title: string;
  description: string;
  whatToBring: string;
  /** Enlace externo ("" si no hay). Solo https. */
  linkUrl: string;
  /** Texto del botón del enlace ("" = "Comprar entradas"). */
  linkLabel: string;
  /** Botón del enlace destacado (oscuro, como la card de arriba de Mi Templo). Apagado: claro. */
  linkPremium: boolean;
  /**
   * El botón del enlace ocupa el lugar de "Quiero ir": el alumno lo toca, se abre el enlace y queda anotado (suma
   * el Aura). Solo vale con enlace y texto cargados y en un encuentro Asisto (`replacesGoingBlock`).
   */
  linkReplacesGoing: boolean;
  /** Texto del botón de anotarse ("" = "Quiero ir"). Solo cuenta en un encuentro Asisto. */
  goingLabel: string;
  mode: EncuentroMode;
  /** Horario de Reservas (solo reservable). */
  scheduleId: number | null;
  /**
   * Día de la semana del horario elegido, 1 (lunes) a 6 (sábado), o null. Lo pone quien elige el horario
   * (o `formFromDetail`); no viaja a la API.
   */
  scheduleDayOfWeek: number | null;
  hasCapacity: boolean;
  capacity: number | null;
  /** "Mostrar cuántos van": solo cuenta sin cupo (con cupo el número se ve siempre). */
  showGoingCount: boolean;
  auraAmount: number;
  whoCanJoin: WhoCanJoin;
  /** ISO (YYYY-MM-DD). En edición hay UNA sola (D-29, DP-46). */
  dates: string[];
  /** "HH:MM" o "" mientras falta. */
  startTime: string;
  /** "HH:MM" o "". */
  arrivalTime: string;
  placeKind: 'sede' | 'otro';
  placeBranchId: number | null;
  placeName: string;
  placeAddress: string;
  /**
   * País del encuentro (fase 221, D-22, Propuesta 22). Solo se elige con "En otro lugar" y si quien crea
   * ve sedes de más de un país; con una sede o un reservable sale del lugar.
   */
  country: EncuentroCountry | null;
  coverKind: CoverKind;
  coverKey: string | null;
  coverUrl: string | null;
  notifyOnPublish: boolean;
  /**
   * Textos propios de los avisos (mig 0374). `null` = texto automático. Una cadena (aunque esté vacía)
   * significa "Cambiar texto" abierto: al mandar se recorta y vacío vuelve a null (`pushTextOrNull`).
   */
  publishPushTitle: string | null;
  publishPushBody: string | null;
  lastCallPushTitle: string | null;
  lastCallPushBody: string | null;
  reminderPushTitle: string | null;
  reminderPushBody: string | null;
  /** Mig 0380: cambio de fecha, hora o lugar, cancelación y "conseguiste lugar". */
  changePushTitle: string | null;
  changePushBody: string | null;
  cancelPushTitle: string | null;
  cancelPushBody: string | null;
  promotedPushTitle: string | null;
  promotedPushBody: string | null;
}

/** Campos de texto propio de los avisos. */
export type PushTextField =
  | 'publishPushTitle'
  | 'publishPushBody'
  | 'lastCallPushTitle'
  | 'lastCallPushBody'
  | 'reminderPushTitle'
  | 'reminderPushBody'
  | 'changePushTitle'
  | 'changePushBody'
  | 'cancelPushTitle'
  | 'cancelPushBody'
  | 'promotedPushTitle'
  | 'promotedPushBody';

/** Lo que las reglas necesitan saber de afuera del formulario. Todo es opcional. */
export interface WizardContext {
  /** Se está editando una fecha ya publicada. */
  editing?: boolean;
  /** Anotados de la fecha que se edita (el cupo no puede bajar de ahí). */
  goingCount?: number;
  /** `country` ausente cuenta como Argentina; las virtuales no cuentan para el país. */
  branches?: Array<{ id: number; name: string; country?: string; isVirtual?: boolean }>;
  schedules?: ReservableSchedule[];
}

export function emptyWizardForm(initialDate?: string): WizardForm {
  return {
    title: '',
    description: '',
    whatToBring: '',
    linkUrl: '',
    linkLabel: '',
    linkPremium: false,
    linkReplacesGoing: false,
    goingLabel: '',
    mode: 'asisto',
    scheduleId: null,
    scheduleDayOfWeek: null,
    hasCapacity: false,
    capacity: null,
    showGoingCount: true,
    auraAmount: AURA_DEFAULT,
    whoCanJoin: 'activos',
    dates: initialDate ? [initialDate] : [],
    startTime: '',
    arrivalTime: '',
    placeKind: 'sede',
    placeBranchId: null,
    placeName: '',
    placeAddress: '',
    country: null,
    coverKind: 'dibujo',
    coverKey: DEFAULT_COVER_KEY,
    coverUrl: null,
    notifyOnPublish: true,
    publishPushTitle: null,
    publishPushBody: null,
    lastCallPushTitle: null,
    lastCallPushBody: null,
    reminderPushTitle: null,
    reminderPushBody: null,
    changePushTitle: null,
    changePushBody: null,
    cancelPushTitle: null,
    cancelPushBody: null,
    promotedPushTitle: null,
    promotedPushBody: null,
  };
}

/** "AR" o "ES"; cualquier otra cosa no es un país que el panel sepa elegir. */
function asEncuentroCountry(code: string | null | undefined): EncuentroCountry | null {
  return code === 'AR' || code === 'ES' ? code : null;
}

/**
 * Arma el formulario para editar UNA fecha (D-29, DP-46): `dates = [detail.date]` y el día del horario
 * del detalle (para que el selector de un reservable solo deje ese día de la semana).
 */
export function formFromDetail(detail: AdminEncuentroDetail): WizardForm {
  const reservable = detail.mode === 'reservable';
  return {
    title: detail.title,
    description: detail.description,
    whatToBring: detail.whatToBring ?? '',
    linkUrl: detail.linkUrl ?? '',
    linkLabel: detail.linkLabel ?? '',
    linkPremium: detail.linkPremium,
    linkReplacesGoing: detail.linkReplacesGoing,
    goingLabel: detail.goingLabel ?? '',
    mode: detail.mode,
    scheduleId: detail.scheduleId,
    scheduleDayOfWeek: detail.scheduleDayOfWeek,
    // En un reservable el cupo es el del horario: no se edita acá.
    hasCapacity: !reservable && detail.capacity !== null,
    capacity: reservable ? null : detail.capacity,
    showGoingCount: detail.showGoingCount,
    auraAmount: detail.auraAmount,
    whoCanJoin: detail.whoCanJoin,
    dates: [detail.date],
    startTime: detail.startTime,
    arrivalTime: detail.arrivalTime ?? '',
    placeKind: detail.placeBranchId === null && detail.placeName ? 'otro' : 'sede',
    placeBranchId: detail.placeBranchId,
    placeName: detail.placeName ?? '',
    placeAddress: detail.placeAddress ?? '',
    country: asEncuentroCountry(detail.country),
    coverKind: detail.coverKind,
    coverKey: detail.coverKey,
    coverUrl: detail.coverUrl,
    notifyOnPublish: detail.notifyOnPublish,
    publishPushTitle: detail.publishPushTitle ?? null,
    publishPushBody: detail.publishPushBody ?? null,
    lastCallPushTitle: detail.lastCallPushTitle ?? null,
    lastCallPushBody: detail.lastCallPushBody ?? null,
    reminderPushTitle: detail.reminderPushTitle ?? null,
    reminderPushBody: detail.reminderPushBody ?? null,
    changePushTitle: detail.changePushTitle ?? null,
    changePushBody: detail.changePushBody ?? null,
    cancelPushTitle: detail.cancelPushTitle ?? null,
    cancelPushBody: detail.cancelPushBody ?? null,
    promotedPushTitle: detail.promotedPushTitle ?? null,
    promotedPushBody: detail.promotedPushBody ?? null,
  };
}

export function clampAura(n: number): number {
  if (!Number.isFinite(n)) return AURA_DEFAULT;
  return Math.min(AURA_MAX, Math.max(AURA_MIN, Math.trunc(n)));
}

// ── Fechas en español (tablas propias: sin Intl, para que el texto sea el mismo en todo navegador) ──

const MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];
/** Índice = día de la semana de JavaScript y de `q-date` (domingo = 0). */
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

interface IsoParts {
  year: number;
  month: number;
  day: number;
}

/** "2026-12-19" o "2026/12/19" a sus partes; null si no es una fecha real. */
function parseIso(value: string): IsoParts | null {
  const match = /^(\d{4})[-/](\d{2})[-/](\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/** "2026/12/19" (q-date) a "2026-12-19". */
export function qdateToIso(value: string): string {
  return value.replace(/\//g, '-');
}

/** "2026-12-19" a "2026/12/19" (q-date). */
export function isoToQdate(value: string): string {
  return value.replace(/-/g, '/');
}

/** Día de la semana de JavaScript (domingo = 0) de una fecha ISO; null si no es fecha. */
export function isoWeekday(iso: string): number | null {
  const p = parseIso(iso);
  return p ? new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() : null;
}

/** Suma días a una fecha ISO (aritmética en UTC: sin saltos de horario de verano). */
export function isoAddDays(iso: string, days: number): string {
  const p = parseIso(iso);
  if (!p) return iso;
  const d = new Date(Date.UTC(p.year, p.month - 1, p.day + days));
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

/** "sábado 19 de diciembre". */
export function longDateEs(iso: string): string {
  const p = parseIso(iso);
  const wd = isoWeekday(iso);
  if (!p || wd === null) return iso;
  return `${WEEKDAYS_LONG[wd]} ${p.day} de ${MONTHS_LONG[p.month - 1]}`;
}

/** "sáb 5 dic". */
export function shortDateEs(iso: string): string {
  const p = parseIso(iso);
  const wd = isoWeekday(iso);
  if (!p || wd === null) return iso;
  return `${WEEKDAYS_SHORT[wd]} ${p.day} ${MONTHS_SHORT[p.month - 1]}`;
}

/** "sábado". */
export function weekdayLongEs(iso: string): string {
  const wd = isoWeekday(iso);
  return wd === null ? '' : (WEEKDAYS_LONG[wd] ?? '');
}

/** "viernes" → "viernes", "sábado" → "sábados" (para "Solo los sábados"). */
export function weekdayPlural(name: string): string {
  return name.endsWith('s') ? name : `${name}s`;
}

/** Nombre del día de un horario de Reservas (1 = lunes ... 6 = sábado). */
export function scheduleWeekdayName(dayOfWeek: number): string {
  return WEEKDAYS_LONG[dayOfWeek] ?? '';
}

/** "21:00" → "21:00", "09:30" → "9:30" (la hora va sin cero inicial). */
export function displayTime(time: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return time;
  return `${Number(match[1])}:${match[2]}`;
}

export function monthName(month: number): string {
  return MONTHS_LONG[month - 1] ?? '';
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** Ficha de fecha de la miniatura y de la portada: mes corto en mayúsculas y día ("DIC", 19). */
export function dateBadge(iso: string): { month: string; day: number } | null {
  const p = parseIso(iso);
  return p ? { month: (MONTHS_SHORT[p.month - 1] ?? '').toUpperCase(), day: p.day } : null;
}

/** "Sábado 19 de diciembre · 21:00" (renglón de fecha de la tarjeta). */
export function cardDateLine(iso: string, startTime: string): string {
  const base = capitalize(longDateEs(iso));
  return startTime ? `${base} · ${displayTime(startTime)}` : base;
}

/** "SÁBADO · 21:00 HS" (kicker de la portada de la página). */
export function pageKicker(iso: string, startTime: string): string {
  const weekday = weekdayLongEs(iso).toUpperCase();
  return startTime ? `${weekday} · ${displayTime(startTime)} HS` : weekday;
}

function joinSpanish(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

function sortedUnique(dates: string[]): string[] {
  return [...new Set(dates.map(qdateToIso))].sort();
}

// ── Selector de fechas (D-05, D-28, D-29) ──

/**
 * Conversión explícita del día de `q-date` (domingo = 0, lunes = 1 ... sábado = 6) al `dayOfWeek` de
 * `schedules` (lunes = 1 ... sábado = 6): coinciden de lunes a sábado. Reservas no abre los domingos,
 * así que el domingo no tiene equivalente (null) y nunca coincide con un horario.
 */
export function scheduleDayOfQdateDay(qdateDay: number): number | null {
  return qdateDay === 0 ? null : qdateDay;
}

export interface DateSelectOptions {
  /** Hoy, YYYY-MM-DD (día local de la sede). */
  today: string;
  mode: EncuentroMode;
  /** 1 a 6, el día del horario elegido; null si no hay horario. */
  scheduleDayOfWeek: number | null;
  /** Fechas ya elegidas (ISO). */
  selected: string[];
  /** Edición: hay UNA fecha y elegir otra la reemplaza, así que el tope de 6 no aplica. */
  single?: boolean;
}

/**
 * `options` de `q-date`: recibe "YYYY/MM/DD". Una fecha ya elegida siempre se puede tocar (destildar).
 * Fuera de eso: desde hoy en adelante; en un reservable, solo el día de la semana del horario (D-28);
 * en "Asisto" cualquier día, domingo incluido (D-05); con 6 elegidas no se suman más (D-29).
 */
export function isDateSelectable(qdate: string, opts: DateSelectOptions): boolean {
  const iso = qdateToIso(qdate);
  if (opts.selected.map(qdateToIso).includes(iso)) return true;
  if (iso < opts.today) return false;
  if (opts.mode === 'reservable' && opts.scheduleDayOfWeek !== null) {
    const wd = isoWeekday(iso);
    if (wd === null || scheduleDayOfQdateDay(wd) !== opts.scheduleDayOfWeek) return false;
  }
  if (!opts.single && opts.selected.length >= MAX_DATES) return false;
  return true;
}

/**
 * Al elegir un horario de otro día, las fechas que no caen ese día se quitan (D-28). Sin horario
 * (`null`) no se quita nada.
 */
export function reconcileDatesWithSchedule(
  dates: string[],
  scheduleDayOfWeek: number | null
): { kept: string[]; removed: string[] } {
  if (scheduleDayOfWeek === null) return { kept: [...dates], removed: [] };
  const kept: string[] = [];
  const removed: string[] = [];
  for (const iso of dates) {
    const wd = isoWeekday(iso);
    if (wd !== null && scheduleDayOfQdateDay(wd) === scheduleDayOfWeek) kept.push(iso);
    else removed.push(iso);
  }
  return { kept, removed };
}

/** Ayuda debajo del selector (UI-SPEC "Selector de fechas"). Vacía si no hay fechas. */
export function datesHelpText(dates: string[]): string {
  const list = sortedUnique(dates);
  const first = list[0];
  if (first === undefined) return '';
  return COPY.datesHelp({
    count: list.length,
    dateLong: longDateEs(first),
    shortList: list.map(shortDateEs).join(' · '),
    isSunday: isoWeekday(first) === 0,
    atMax: list.length >= MAX_DATES,
  });
}

// ── País del encuentro (fase 221, D-22, Propuesta 22) ──

type BranchLike = NonNullable<WizardContext['branches']>[number];

/** País de una sede: sin dato cuenta como Argentina (como en la API); null si no es AR ni ES. */
function branchCountryCode(branch: BranchLike): EncuentroCountry | null {
  return asEncuentroCountry(branch.country ?? 'AR');
}

/** Países de las sedes que ve quien crea, sin repetir y siempre en el mismo orden. Ignora las virtuales. */
export function branchCountries(branches: BranchLike[]): EncuentroCountry[] {
  const found = new Set<EncuentroCountry>();
  for (const branch of branches) {
    if (branch.isVirtual) continue;
    const code = branchCountryCode(branch);
    if (code !== null) found.add(code);
  }
  return (['AR', 'ES'] as const).filter((code) => found.has(code));
}

/**
 * ¿Hay que preguntar "¿En qué país?"? Solo con "En otro lugar" en un encuentro "Asisto" y si quien crea
 * ve sedes de más de un país: con una sede o un reservable el país sale del lugar, y con sedes de un
 * solo país no hay nada que elegir.
 */
export function needsCountryQuestion(form: WizardForm, branches: BranchLike[]): boolean {
  return (
    form.placeKind === 'otro' && form.mode === 'asisto' && branchCountries(branches).length > 1
  );
}

/**
 * País del encuentro según el formulario, o null si todavía no se puede saber. Un reservable toma el
 * país de la sede de su horario; una sede elegida, el suyo; "En otro lugar", el elegido o el único país
 * de las sedes que ve quien crea.
 */
export function encuentroCountryOf(form: WizardForm, ctx: WizardContext): EncuentroCountry | null {
  const branches = ctx.branches ?? [];
  if (form.mode === 'reservable') {
    const schedule = ctx.schedules?.find((x) => x.id === form.scheduleId);
    const branch = schedule ? branches.find((b) => b.id === schedule.branchId) : undefined;
    return branch ? branchCountryCode(branch) : null;
  }
  if (form.placeKind === 'sede') {
    const branch = branches.find((b) => b.id === form.placeBranchId);
    return branch ? branchCountryCode(branch) : null;
  }
  if (form.country !== null) return form.country;
  const countries = branchCountries(branches);
  return countries.length === 1 ? (countries[0] ?? null) : null;
}

/** "AR" → "Argentina", "ES" → "España". Un código desconocido se devuelve tal cual. */
export function countryLabel(code: string): string {
  return COPY.countries[code] ?? code;
}

/**
 * Aplica un parche al formulario sin dejar un país que contradiga al lugar (T-221-52): al pasar a una sede
 * o a un reservable el país elegido se limpia, porque desde ahí lo decide el lugar.
 */
export function withCountryReset(
  form: WizardForm,
  patch: Partial<WizardForm>
): Partial<WizardForm> {
  const leavesOtherPlace = patch.placeKind === 'sede' || patch.mode === 'reservable';
  if (leavesOtherPlace && form.country !== null && patch.country === undefined) {
    return { ...patch, country: null };
  }
  return patch;
}

// ── Validación por paso ──

/**
 * El enlace es opcional: vacío vale. Con texto tiene que empezar con https://, ser una URL de verdad y
 * tener hasta 500 letras (la API lo vuelve a controlar).
 */
/** El texto que ve el alumno en el botón del enlace: el escrito o, si está vacío, "Comprar entradas". */
export function linkButtonLabel(form: Pick<WizardForm, 'linkLabel'>): string {
  return form.linkLabel.trim() || COPY.fields.linkDefaultLabel;
}

/** El interruptor del botón arranca prendido si el encuentro ya tiene enlace o texto cargados. */
/** "Destacado" solo vale con un enlace cargado: sin enlace se manda (y se compara) apagado. */
export function effectiveLinkPremium(form: Pick<WizardForm, 'linkUrl' | 'linkPremium'>): boolean {
  return form.linkUrl.trim() !== '' && form.linkPremium;
}

/** Por qué no se puede reemplazar "Quiero ir" por el botón del enlace: falta el enlace o el texto, o el encuentro es con reserva. */
export type ReplacesGoingBlock = 'link' | 'reservable';

/**
 * El botón del enlace solo puede ir en el lugar de "Quiero ir" con un enlace https válido y un texto cargados, y en
 * un encuentro Asisto (el de reserva se anota desde Reservas y la app no lo reemplaza). null = se puede.
 */
export function replacesGoingBlock(
  form: Pick<WizardForm, 'linkUrl' | 'linkLabel' | 'mode'>
): ReplacesGoingBlock | null {
  if (form.linkUrl.trim() === '' || !isValidLinkUrl(form.linkUrl) || form.linkLabel.trim() === '') {
    return 'link';
  }
  return form.mode === 'reservable' ? 'reservable' : null;
}

/**
 * Lo que se manda y se compara: la opción solo cuenta si se puede usar. El valor del formulario no se pierde
 * mientras se edita (si se vuelve a cargar el enlace, la opción vuelve), pero lo guardado nunca queda prendido
 * sin enlace, igual que `effectiveLinkPremium`.
 */
export function effectiveLinkReplacesGoing(
  form: Pick<WizardForm, 'linkUrl' | 'linkLabel' | 'mode' | 'linkReplacesGoing'>
): boolean {
  return form.linkReplacesGoing && replacesGoingBlock(form) === null;
}

/**
 * Texto del botón de anotarse que se manda y se dibuja: el escrito (recortado) o null ("Quiero ir"). En un
 * encuentro con reserva el botón es "Reservar", así que no cuenta (lo guardado nunca lo lleva).
 */
export function effectiveGoingLabel(form: Pick<WizardForm, 'goingLabel' | 'mode'>): string | null {
  return form.mode === 'reservable' ? null : textOrNull(form.goingLabel);
}

export function hasLinkButton(form: Pick<WizardForm, 'linkUrl' | 'linkLabel'>): boolean {
  return form.linkUrl.trim() !== '' || form.linkLabel.trim() !== '';
}

export function isValidLinkUrl(value: string): boolean {
  const url = value.trim();
  if (url === '') return true;
  if (url.length > LINK_URL_MAX || !/^https:\/\//i.test(url)) return false;
  try {
    return new URL(url).hostname !== '';
  } catch {
    return false;
  }
}

function validCapacity(form: WizardForm): boolean {
  const cap = form.capacity;
  return cap !== null && Number.isInteger(cap) && cap >= 1 && cap <= MAX_CAPACITY;
}

// ── Textos propios de los avisos (mig 0374) ──

export type AvisoKey = 'publish' | 'lastCall' | 'reminder' | 'change' | 'cancelled' | 'promoted';

/** Los dos campos (título y texto) de cada aviso. */
export const AVISO_FIELDS: Record<AvisoKey, { title: PushTextField; body: PushTextField }> = {
  publish: { title: 'publishPushTitle', body: 'publishPushBody' },
  lastCall: { title: 'lastCallPushTitle', body: 'lastCallPushBody' },
  reminder: { title: 'reminderPushTitle', body: 'reminderPushBody' },
  change: { title: 'changePushTitle', body: 'changePushBody' },
  cancelled: { title: 'cancelPushTitle', body: 'cancelPushBody' },
  promoted: { title: 'promotedPushTitle', body: 'promotedPushBody' },
};

/**
 * Avisos con texto editable que salen para este formulario, en el orden de las tarjetas: el de publicación
 * solo en el alta y con "Avisar al publicar" prendido; último llamado, recordatorio, cambio y cancelación solo
 * en "Asisto" (en un reservable las personas están en Reservas); "conseguiste lugar" además solo con cupo
 * (sin cupo no hay lista de espera).
 */
export function activeAvisos(form: WizardForm, editing: boolean): AvisoKey[] {
  const keys: AvisoKey[] = [];
  if (!editing && form.notifyOnPublish) keys.push('publish');
  if (form.mode === 'asisto') {
    keys.push('lastCall', 'reminder', 'change', 'cancelled');
    if (form.hasCapacity) keys.push('promoted');
  }
  return keys;
}

/** Largo de un texto de aviso como lo cuenta la API: recortado y por letra (un emoji cuenta 1). */
export function pushLength(text: string): number {
  return Array.from(text.trim()).length;
}

/** Texto propio recortado; vacío o null vuelve a "texto automático" (null). */
export function pushTextOrNull(value: string | null): string | null {
  return value === null ? null : textOrNull(value);
}

/** Errores del paso `step` (1 a 7). Vacía si está bien. */
export function stepErrors(form: WizardForm, step: number, ctx: WizardContext = {}): string[] {
  const e = COPY.errors;
  const errors: string[] = [];
  const reservable = form.mode === 'reservable';
  switch (step) {
    case 1:
      if (!form.title.trim()) errors.push(e.name);
      if (!form.description.trim()) errors.push(e.description);
      if (!isValidLinkUrl(form.linkUrl)) errors.push(e.linkUrl);
      if (form.linkLabel.trim().length > LINK_LABEL_MAX) errors.push(e.linkLabel);
      break;
    case 2:
      if (reservable) {
        if (form.scheduleId === null) errors.push(e.schedule);
      } else {
        if (form.hasCapacity) {
          if (!validCapacity(form)) errors.push(e.capacity);
          else if (
            ctx.editing &&
            ctx.goingCount !== undefined &&
            form.capacity !== null &&
            form.capacity < ctx.goingCount
          ) {
            errors.push(COPY.capacityTooLow(ctx.goingCount));
          }
        }
        if (form.goingLabel.trim().length > LINK_LABEL_MAX) errors.push(e.goingLabel);
      }
      break;
    case 3:
      if (form.dates.length === 0) errors.push(e.date);
      if (!reservable) {
        if (!form.startTime) errors.push(e.startTime);
        else if (form.arrivalTime && form.arrivalTime >= form.startTime) {
          errors.push(e.arrivalBeforeStart);
        }
      }
      break;
    case 4:
      if (!reservable) {
        if (form.placeKind === 'sede' && form.placeBranchId === null) errors.push(e.sede);
        if (form.placeKind === 'otro' && !form.placeName.trim()) errors.push(e.placeName);
      }
      break;
    case 5:
      // En edición el país se muestra y no se cambia: nunca bloquea guardar.
      if (!ctx.editing && needsCountryQuestion(form, ctx.branches ?? []) && form.country === null) {
        errors.push(e.country);
      }
      break;
    case 6:
      if (form.coverKind === 'foto' && !form.coverUrl) errors.push(e.photo);
      break;
    case 7:
      // Un título automático puede pasar del máximo (el nombre del encuentro llega a 80): solo cuenta el
      // texto que el admin dejó escrito. Y solo los avisos que de verdad salen.
      for (const key of activeAvisos(form, ctx.editing === true)) {
        const fields = AVISO_FIELDS[key];
        const label = COPY.avisos[key].short;
        if (pushLength(form[fields.title] ?? '') > PUSH_TITLE_MAX)
          errors.push(e.pushTitle(label, PUSH_TITLE_MAX));
        if (pushLength(form[fields.body] ?? '') > PUSH_BODY_MAX)
          errors.push(e.pushBody(label, PUSH_BODY_MAX));
      }
      break;
    default:
      break;
  }
  return errors;
}

/** Todo lo que falta para publicar (pasos 1 a 7), sin repetir y en el orden de los pasos. */
export function missingForPublish(form: WizardForm, ctx: WizardContext = {}): string[] {
  const all: string[] = [];
  for (let step = 1; step <= 7; step++) all.push(...stepErrors(form, step, ctx));
  return [...new Set(all)];
}

// ── Cuerpos para la API ──

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

interface PlaceFields {
  placeBranchId: number | null;
  placeName: string | null;
  placeAddress: string | null;
}

/** Con sede: sin lugar escrito. Con lugar escrito: sin sede. */
export function placeFields(form: WizardForm): PlaceFields {
  if (form.placeKind === 'sede') {
    return { placeBranchId: form.placeBranchId, placeName: null, placeAddress: null };
  }
  return {
    placeBranchId: null,
    placeName: textOrNull(form.placeName),
    placeAddress: textOrNull(form.placeAddress),
  };
}

interface CoverFields {
  coverKind: CoverKind;
  coverKey: string | null;
  coverUrl: string | null;
}

function coverFields(form: WizardForm): CoverFields {
  if (form.coverKind === 'foto') {
    return { coverKind: 'foto', coverKey: null, coverUrl: form.coverUrl };
  }
  return { coverKind: 'dibujo', coverKey: form.coverKey ?? DEFAULT_COVER_KEY, coverUrl: null };
}

function effectiveCapacity(form: WizardForm): number | null {
  return form.mode === 'asisto' && form.hasCapacity && form.capacity !== null
    ? form.capacity
    : null;
}

/**
 * "Mostrar cuántos van" solo existe sin cupo: con cupo (o en un reservable, que usa el cupo del horario)
 * el número se ve siempre, y eso es lo que se manda.
 */
function effectiveShowGoingCount(form: WizardForm): boolean {
  return form.mode === 'reservable' || effectiveCapacity(form) !== null
    ? true
    : form.showGoingCount;
}

/**
 * Cuerpo del alta. Un reservable no manda cupo, Aura, llegada ni lugar (los pone el servidor). El país solo
 * viaja con "En otro lugar" (T-221-52): en una sede o en un reservable lo decide el lugar y un país
 * mandado de más podría contradecirlo. Con "En otro lugar" va el elegido o, si el panel no preguntó
 * porque ve sedes de un solo país, ese país.
 */
export function toCreateBody(form: WizardForm, ctx: WizardContext = {}): CreateEncuentroBody {
  const reservable = form.mode === 'reservable';
  const place: PlaceFields = reservable
    ? { placeBranchId: null, placeName: null, placeAddress: null }
    : placeFields(form);
  const country = !reservable && form.placeKind === 'otro' ? encuentroCountryOf(form, ctx) : null;
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    whatToBring: textOrNull(form.whatToBring),
    linkUrl: textOrNull(form.linkUrl),
    linkLabel: textOrNull(form.linkLabel),
    linkPremium: effectiveLinkPremium(form),
    linkReplacesGoing: effectiveLinkReplacesGoing(form),
    goingLabel: effectiveGoingLabel(form),
    mode: form.mode,
    scheduleId: reservable ? form.scheduleId : null,
    capacity: effectiveCapacity(form),
    showGoingCount: effectiveShowGoingCount(form),
    auraAmount: reservable ? 0 : clampAura(form.auraAmount),
    whoCanJoin: form.whoCanJoin,
    dates: sortedUnique(form.dates),
    startTime: form.startTime,
    arrivalTime: reservable ? null : textOrNull(form.arrivalTime),
    ...place,
    ...(country !== null ? { country } : {}),
    ...coverFields(form),
    notifyOnPublish: form.notifyOnPublish,
    ...createPushTexts(form),
  };
}

/**
 * Textos propios del alta: solo los de avisos que salen (el servidor igual guarda NULL el de publicación si
 * no se avisa y los de último llamado y recordatorio en un reservable) y solo si quedó algo escrito.
 */
function createPushTexts(form: WizardForm): Partial<Record<PushTextField, string>> {
  const out: Partial<Record<PushTextField, string>> = {};
  for (const key of activeAvisos(form, false)) {
    for (const field of [AVISO_FIELDS[key].title, AVISO_FIELDS[key].body]) {
      const text = pushTextOrNull(form[field]);
      if (text !== null) out[field] = text;
    }
  }
  return out;
}

/** Textos de aviso que acepta el PATCH de una fecha: todos menos los de publicación (ya salió). */
type UpdatePushField = Exclude<PushTextField, 'publishPushTitle' | 'publishPushBody'>;

function isUpdatePushField(field: PushTextField): field is UpdatePushField {
  return field !== 'publishPushTitle' && field !== 'publishPushBody';
}

/**
 * Cuerpo del PATCH de UNA fecha: SOLO lo que cambió (el servidor rechaza un cuerpo vacío con 400, así
 * que quien llama no manda nada si el resultado es `{}`). El cambio de fecha va como `date` (nunca
 * `dates`). El lugar viaja entero (los tres campos) si cambió algo. Un reservable no manda hora, lugar
 * ni cupo: el servidor los rechaza con 400. El país nunca viaja: no se cambia después de publicar.
 */
export function toUpdateBody(initial: WizardForm, form: WizardForm): UpdateEncuentroBody {
  const body: UpdateEncuentroBody = {};
  const reservable = form.mode === 'reservable';

  if (form.title.trim() !== initial.title.trim()) body.title = form.title.trim();
  if (form.description.trim() !== initial.description.trim()) {
    body.description = form.description.trim();
  }
  if (textOrNull(form.whatToBring) !== textOrNull(initial.whatToBring)) {
    body.whatToBring = textOrNull(form.whatToBring);
  }
  if (textOrNull(form.linkUrl) !== textOrNull(initial.linkUrl)) {
    body.linkUrl = textOrNull(form.linkUrl);
  }
  if (textOrNull(form.linkLabel) !== textOrNull(initial.linkLabel)) {
    body.linkLabel = textOrNull(form.linkLabel);
  }
  if (effectiveLinkPremium(form) !== effectiveLinkPremium(initial)) {
    body.linkPremium = effectiveLinkPremium(form);
  }
  if (effectiveLinkReplacesGoing(form) !== effectiveLinkReplacesGoing(initial)) {
    body.linkReplacesGoing = effectiveLinkReplacesGoing(form);
  }
  if (effectiveGoingLabel(form) !== effectiveGoingLabel(initial)) {
    body.goingLabel = effectiveGoingLabel(form);
  }

  const newDate = form.dates[0];
  if (newDate !== undefined && newDate !== initial.dates[0]) body.date = qdateToIso(newDate);

  if (!reservable) {
    if (form.startTime !== initial.startTime) body.startTime = form.startTime;
    if (textOrNull(form.arrivalTime) !== textOrNull(initial.arrivalTime)) {
      body.arrivalTime = textOrNull(form.arrivalTime);
    }
    const place = placeFields(form);
    const was = placeFields(initial);
    if (
      place.placeBranchId !== was.placeBranchId ||
      place.placeName !== was.placeName ||
      place.placeAddress !== was.placeAddress
    ) {
      body.placeBranchId = place.placeBranchId;
      body.placeName = place.placeName;
      body.placeAddress = place.placeAddress;
    }
    if (effectiveCapacity(form) !== effectiveCapacity(initial)) {
      body.capacity = effectiveCapacity(form);
    }
    if (effectiveShowGoingCount(form) !== effectiveShowGoingCount(initial)) {
      body.showGoingCount = effectiveShowGoingCount(form);
    }
    // Textos de los avisos que salen: solo si cambiaron (el de publicación ya salió y la API lo rechaza).
    // En un reservable no se mandan nunca (la API da 400 con un valor que no sea null) y el de "conseguiste
    // lugar" tampoco si ya no hay cupo (su tarjeta no se muestra).
    for (const key of activeAvisos(form, true)) {
      for (const field of [AVISO_FIELDS[key].title, AVISO_FIELDS[key].body]) {
        if (!isUpdatePushField(field)) continue;
        const text = pushTextOrNull(form[field]);
        if (text !== pushTextOrNull(initial[field])) body[field] = text;
      }
    }
  }

  const cover = coverFields(form);
  const was = coverFields(initial);
  if (
    cover.coverKind !== was.coverKind ||
    cover.coverKey !== was.coverKey ||
    cover.coverUrl !== was.coverUrl
  ) {
    body.coverKind = cover.coverKind;
    body.coverKey = cover.coverKey;
    body.coverUrl = cover.coverUrl;
  }

  return body;
}

// ── Borradores (mig 0374) ──

/** Lo que se guarda en el servidor: el formulario tal cual más su versión. */
export function toDraftForm(form: WizardForm): Record<string, unknown> {
  return { ...form, dates: [...form.dates], formVersion: DRAFT_FORM_VERSION };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type Sanitizer<T> = (value: unknown, fallback: T) => T;

const asString: Sanitizer<string> = (v, fallback) => (typeof v === 'string' ? v : fallback);
const asBoolean: Sanitizer<boolean> = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
const asNumber: Sanitizer<number> = (v, fallback) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const asIntOrNull: Sanitizer<number | null> = (v, fallback) => {
  if (v === null) return null;
  return typeof v === 'number' && Number.isInteger(v) ? v : fallback;
};
const asStringOrNull: Sanitizer<string | null> = (v, fallback) => {
  if (v === null) return null;
  return typeof v === 'string' ? v : fallback;
};
function oneOf<T extends string>(allowed: readonly T[]): Sanitizer<T> {
  return (v, fallback) => (allowed.find((x) => x === v) ?? fallback) as T;
}
const asCountry: Sanitizer<EncuentroCountry | null> = (v, fallback) => {
  if (v === null) return null;
  return v === 'AR' || v === 'ES' ? v : fallback;
};
const asDates: Sanitizer<string[]> = (v, fallback) => {
  if (!Array.isArray(v)) return fallback;
  const dates = v.filter((x): x is string => typeof x === 'string' && parseIso(x) !== null);
  return sortedUnique(dates).slice(0, MAX_DATES);
};

/**
 * Arma el formulario del asistente desde lo guardado en un borrador. Pura y tolerante: ignora las claves
 * que no conoce, completa las que faltan con las del formulario vacío y descarta los valores de tipo
 * equivocado (un borrador viejo o a medias nunca rompe el asistente). Con `today`, las fechas que ya
 * pasaron se sacan (publicarlas daría error): el asistente las marca como "falta la fecha".
 */
export function formFromDraft(raw: unknown, today?: string): WizardForm {
  const base = emptyWizardForm();
  const src: Record<string, unknown> = isRecord(raw) ? raw : {};
  const dates = asDates(src.dates, base.dates);
  return {
    title: asString(src.title, base.title),
    description: asString(src.description, base.description),
    whatToBring: asString(src.whatToBring, base.whatToBring),
    linkUrl: asString(src.linkUrl, base.linkUrl),
    linkLabel: asString(src.linkLabel, base.linkLabel),
    linkPremium: asBoolean(src.linkPremium, base.linkPremium),
    linkReplacesGoing: asBoolean(src.linkReplacesGoing, base.linkReplacesGoing),
    goingLabel: asString(src.goingLabel, base.goingLabel),
    mode: oneOf<EncuentroMode>(['asisto', 'reservable'])(src.mode, base.mode),
    scheduleId: asIntOrNull(src.scheduleId, base.scheduleId),
    scheduleDayOfWeek: asIntOrNull(src.scheduleDayOfWeek, base.scheduleDayOfWeek),
    hasCapacity: asBoolean(src.hasCapacity, base.hasCapacity),
    capacity: asIntOrNull(src.capacity, base.capacity),
    showGoingCount: asBoolean(src.showGoingCount, base.showGoingCount),
    auraAmount: clampAura(asNumber(src.auraAmount, base.auraAmount)),
    whoCanJoin: oneOf<WhoCanJoin>(['activos', 'todos'])(src.whoCanJoin, base.whoCanJoin),
    dates: today === undefined ? dates : dates.filter((iso) => iso >= today),
    startTime: asString(src.startTime, base.startTime),
    arrivalTime: asString(src.arrivalTime, base.arrivalTime),
    placeKind: oneOf<'sede' | 'otro'>(['sede', 'otro'])(src.placeKind, base.placeKind),
    placeBranchId: asIntOrNull(src.placeBranchId, base.placeBranchId),
    placeName: asString(src.placeName, base.placeName),
    placeAddress: asString(src.placeAddress, base.placeAddress),
    country: asCountry(src.country, base.country),
    coverKind: oneOf<CoverKind>(['dibujo', 'foto'])(src.coverKind, base.coverKind),
    coverKey: asStringOrNull(src.coverKey, base.coverKey),
    coverUrl: asStringOrNull(src.coverUrl, base.coverUrl),
    notifyOnPublish: asBoolean(src.notifyOnPublish, base.notifyOnPublish),
    publishPushTitle: asStringOrNull(src.publishPushTitle, base.publishPushTitle),
    publishPushBody: asStringOrNull(src.publishPushBody, base.publishPushBody),
    lastCallPushTitle: asStringOrNull(src.lastCallPushTitle, base.lastCallPushTitle),
    lastCallPushBody: asStringOrNull(src.lastCallPushBody, base.lastCallPushBody),
    reminderPushTitle: asStringOrNull(src.reminderPushTitle, base.reminderPushTitle),
    reminderPushBody: asStringOrNull(src.reminderPushBody, base.reminderPushBody),
    changePushTitle: asStringOrNull(src.changePushTitle, base.changePushTitle),
    changePushBody: asStringOrNull(src.changePushBody, base.changePushBody),
    cancelPushTitle: asStringOrNull(src.cancelPushTitle, base.cancelPushTitle),
    cancelPushBody: asStringOrNull(src.cancelPushBody, base.cancelPushBody),
    promotedPushTitle: asStringOrNull(src.promotedPushTitle, base.promotedPushTitle),
    promotedPushBody: asStringOrNull(src.promotedPushBody, base.promotedPushBody),
  };
}

// ── Avisos que salen solos (paso 7, D-21, D-27) ──

export interface AutoNotice {
  key: 'publish' | 'reminder' | 'change' | 'lastCall' | 'gotSpot';
  text: string;
  /** Prendido (ícono verde) o apagado (ícono gris). */
  on: boolean;
}

/** `countryName`: el país ya escrito ("Argentina"), o null mientras no se sabe. */
export function autoNotices(form: WizardForm, countryName: string | null = null): AutoNotice[] {
  const t = COPY.autoNotices;
  const reservable = form.mode === 'reservable';
  const many = form.dates.length >= 2;
  const lines: AutoNotice[] = [
    {
      key: 'publish',
      text: t.onPublish(countryName) + (many ? t.onPublishMany : ''),
      on: form.notifyOnPublish,
    },
    {
      key: 'reminder',
      text: reservable ? t.reminderReservable : t.reminder,
      on: !reservable,
    },
    { key: 'change', text: t.change, on: true },
    {
      key: 'lastCall',
      text: reservable ? t.lastCallReservable : t.lastCall + (many ? t.lastCallMany : ''),
      on: !reservable,
    },
  ];
  if (!reservable && form.hasCapacity) {
    lines.push({ key: 'gotSpot', text: t.gotSpot, on: true });
  }
  return lines;
}

// ── Vista previa (pasos 6 y 7) ──

/**
 * Lugar como lo va a leer el alumno: la sede del horario en un reservable, la sede elegida, o el lugar
 * escrito. "" mientras falta.
 */
export function placeLabelOf(form: WizardForm, ctx: WizardContext = {}): string {
  if (form.mode === 'reservable') {
    return ctx.schedules?.find((x) => x.id === form.scheduleId)?.branchName ?? '';
  }
  if (form.placeKind === 'otro') return form.placeName.trim();
  return ctx.branches?.find((b) => b.id === form.placeBranchId)?.name ?? '';
}

/**
 * Hora de inicio que va a tener el encuentro: la escrita en "Asisto"; en un reservable, la del horario de
 * Reservas elegido ("" mientras no hay horario). Los avisos la nombran.
 */
export function effectiveStartTime(form: WizardForm, ctx: WizardContext = {}): string {
  if (form.mode === 'reservable') {
    const schedule = ctx.schedules?.find((x) => x.id === form.scheduleId);
    return schedule ? schedule.startTime.slice(0, 5) : '';
  }
  return form.startTime;
}

/** Lo que `EncuentroCardPreview` necesita del formulario (todo menos `variant`). */
export interface PreviewInputs {
  title: string;
  date: string | null;
  startTime: string;
  placeLabel: string;
  coverKind: CoverKind;
  coverKey: string | null;
  coverUrl: string | null;
  capacity: number | null;
  datesCount: number;
  /**
   * El número de la ficha de Aura del botón (fase 220.1 D-09 y sketch 047, espejo de `asistoAuraBackdrop`
   * de la app): solo en modo Asisto y con Aura mayor a 0; si no, null (botón sin ficha).
   */
  auraBackdrop: number | null;
  /**
   * Texto del botón del enlace externo que el alumno ve, ya anotado, en el lugar de "Quiero ir" (espejo de
   * `goingLinkButton` de la app), o null si el encuentro no tiene un enlace https válido.
   */
  linkLabel: string | null;
  /** Ese botón va destacado (oscuro) o claro. */
  linkPremium: boolean;
  /**
   * El botón del enlace ya ocupa el lugar de "Quiero ir" (con la ficha de Aura), antes de anotarse (espejo de
   * `replacesGoingLinkButton` de la app). Solo con `linkLabel` no nulo.
   */
  linkReplacesGoing: boolean;
  /** Texto propio del botón de anotarse, o null: la vista previa dibuja "Quiero ir". Solo en Asisto. */
  goingLabel: string | null;
}

/** El botón del enlace solo se dibuja con un enlace cargado y válido (https), igual que en la app. */
export function previewLinkLabel(form: Pick<WizardForm, 'linkUrl' | 'linkLabel'>): string | null {
  return form.linkUrl.trim() !== '' && isValidLinkUrl(form.linkUrl) ? linkButtonLabel(form) : null;
}

/** Misma regla que `asistoAuraBackdrop` de la app, para un encuentro todavía sin anotados. */
export function previewAuraBackdrop(form: Pick<WizardForm, 'mode' | 'auraAmount'>): number | null {
  return form.mode === 'asisto' && form.auraAmount > 0 ? form.auraAmount : null;
}

export function previewInputs(form: WizardForm, ctx: WizardContext = {}): PreviewInputs {
  const dates = sortedUnique(form.dates);
  return {
    title: form.title,
    date: dates[0] ?? null,
    startTime: form.startTime,
    placeLabel: placeLabelOf(form, ctx),
    coverKind: form.coverKind,
    coverKey: form.coverKey,
    coverUrl: form.coverUrl,
    capacity: effectiveCapacity(form),
    datesCount: dates.length,
    auraBackdrop: previewAuraBackdrop(form),
    linkLabel: previewLinkLabel(form),
    linkPremium: effectiveLinkPremium(form),
    linkReplacesGoing: effectiveLinkReplacesGoing(form),
    goingLabel: effectiveGoingLabel(form),
  };
}

// ── Frase que se va armando ──

export interface SummaryPart {
  text: string;
  /** Paso al que lleva tocar esta parte (1 a 7), o null si es solo texto de unión. */
  step: number | null;
  /** Es un dato que falta (se pinta en rojo). */
  missing: boolean;
}

function part(text: string, step: number | null = null, missing = false): SummaryPart {
  return { text, step, missing };
}

function placeSummary(form: WizardForm, ctx: WizardContext): SummaryPart {
  const s = COPY.summary;
  if (form.mode === 'reservable') {
    const schedule = ctx.schedules?.find((x) => x.id === form.scheduleId);
    return schedule ? part(schedule.branchName, 2) : part(s.missingSchedule, 2, true);
  }
  if (form.placeKind === 'sede') {
    const branch = ctx.branches?.find((b) => b.id === form.placeBranchId);
    return branch ? part(branch.name, 4) : part(s.missingPlace, 4, true);
  }
  const name = form.placeName.trim();
  return name ? part(name, 4) : part(s.missingPlace, 4, true);
}

function countrySummary(form: WizardForm, ctx: WizardContext): SummaryPart {
  const country = encuentroCountryOf(form, ctx);
  return country === null
    ? part(COPY.summary.missingCountry, 5, true)
    : part(countryLabel(country), 5);
}

function signupSummary(form: WizardForm): SummaryPart[] {
  const s = COPY.summary;
  if (form.mode === 'reservable') return [part(s.reservableSentence, 2)];
  const out: SummaryPart[] = [];
  if (form.hasCapacity) {
    if (validCapacity(form)) {
      out.push(part(`Cupo de ${form.capacity}, con lista de espera`, 2));
    } else {
      out.push(part(s.missingCapacity, 2, true));
    }
  } else {
    out.push(part(s.noCapacity, 2));
  }
  const aura = clampAura(form.auraAmount);
  out.push(part('. Anotarse '));
  out.push(part(aura > 0 ? `da ${aura} de Aura` : 'no da Aura', 2));
  out.push(part('.'));
  return out;
}

/**
 * La frase que se arma mientras se responde. Las partes concatenadas (`parts.map(p => p.text).join('')`)
 * son la oración completa; las que tienen `step` llevan a su paso y las `missing` son datos que faltan.
 */
export function summaryPhrase(form: WizardForm, ctx: WizardContext = {}): SummaryPart[] {
  const s = COPY.summary;
  const title = form.title.trim();
  const dates = sortedUnique(form.dates);
  const parts: SummaryPart[] = [title ? part(title, 1) : part(s.missingName, 1, true), part(', ')];

  const first = dates[0];
  if (first === undefined) {
    parts.push(part(s.missingDate, 3, true));
  } else {
    const dateText =
      dates.length === 1
        ? `el ${longDateEs(first)}`
        : `${dates.length} fechas (${joinSpanish(dates.map(shortDateEs))})`;
    if (form.startTime) {
      parts.push(part(`${dateText} a las ${displayTime(form.startTime)}`, 3));
    } else {
      parts.push(part(dateText, 3), part(', '), part(s.missingTime, 3, true));
    }
  }

  parts.push(part(', en '), placeSummary(form, ctx), part('.'));
  parts.push(
    part(` ${s.forPrefix}`),
    part(form.whoCanJoin === 'activos' ? s.audienceActivos : s.audienceTodos, 5),
    part(' de '),
    countrySummary(form, ctx),
    part('. ')
  );
  parts.push(...signupSummary(form));
  return parts;
}
