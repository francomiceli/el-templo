/**
 * Validación de la fecha de nacimiento en el alta y la edición de alumnos (2026-12-03).
 *
 * El selector de fecha abre en el año actual: si se elegía el día sin tocar el año quedaba
 * "28/04/2026" y la comunidad trataba al alumno como menor de 18. El API ahora rechaza con 400
 * (`el-templo-api/src/modules/members/date-of-birth.ts`, misma regla y mismos mensajes); esto avisa
 * antes de guardar. Réplica: si cambia allá, cambia acá.
 */
import { todayInTz } from 'src/utils/tz';

export const DOB_MIN_AGE = 10;
export const DOB_MAX_AGE = 110;
const TIMEZONE = 'America/Argentina/Buenos_Aires';

export const DOB_MESSAGES = {
  invalid: 'La fecha de nacimiento no es válida.',
  future: 'La fecha de nacimiento no puede ser posterior a hoy.',
  tooYoung: `Revisá el año de nacimiento: con esa fecha el alumno tendría menos de ${DOB_MIN_AGE} años.`,
  tooOld: `Revisá el año de nacimiento: con esa fecha el alumno tendría más de ${DOB_MAX_AGE} años.`,
} as const;

function isRealIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function yearsBefore(todayLocal: string, years: number): string {
  const year = String(Number(todayLocal.slice(0, 4)) - years).padStart(4, '0');
  const candidate = `${year}${todayLocal.slice(4, 10)}`;
  return isRealIsoDate(candidate) ? candidate : `${year}-02-28`;
}

/** Hoy en Argentina ("YYYY-MM-DD"): el `max` del selector de fecha. */
export function todayForDateOfBirth(now: Date = new Date()): string {
  return todayInTz(TIMEZONE, now);
}

/** Mensaje de error, o null si es plausible. Vacío = válido (lo exige otra regla). */
export function dateOfBirthError(
  value: string | null | undefined,
  todayLocal: string = todayForDateOfBirth()
): string | null {
  const raw = (value ?? '').trim();
  if (raw === '') return null;
  if (!isRealIsoDate(raw)) return DOB_MESSAGES.invalid;
  if (raw > todayLocal) return DOB_MESSAGES.future;
  if (raw > yearsBefore(todayLocal, DOB_MIN_AGE)) return DOB_MESSAGES.tooYoung;
  if (raw <= yearsBefore(todayLocal, DOB_MAX_AGE + 1)) return DOB_MESSAGES.tooOld;
  return null;
}

/** Regla de Quasar (`:rules`) sobre `dateOfBirthError`. */
export function dateOfBirthRule(value: string | null | undefined): true | string {
  return dateOfBirthError(value) ?? true;
}
