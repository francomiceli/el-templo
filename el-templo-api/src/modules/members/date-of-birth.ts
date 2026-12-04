// Module: members
//
// 2026-12-03: plausibilidad de la fecha de nacimiento que carga el staff.
//
// El selector de fecha del admin abre en el año actual: si se elige el día y no
// se toca el año, queda "28/04/2026". En prod había ~380 alumnos con el año de
// nacimiento igual al de su alta, y la comunidad los trataba como menores de 18
// (ocultos, sin interruptores). La migración 0375 vació esas fechas con esta
// misma regla, y desde acá el alta y la edición las rechazan con un 400.
//
// Regla: fecha real del calendario, no posterior a hoy, y una edad entre
// DOB_MIN_AGE y DOB_MAX_AGE años. Compara cadenas ISO, igual que `isMinor`
// (scheduling/community-visibility.ts), sin `Date` con zona.

import { BadRequestError } from "../shared/errors";
import { DEFAULT_TENANT_TIMEZONE, todayInTz } from "../shared/date-utils";

/** Menos que esto es casi seguro un año mal elegido (los menores reales tienen 13 o más). */
export const DOB_MIN_AGE = 10;
/** Más que esto es un año mal tipeado (había 984, 1111, 1875). */
export const DOB_MAX_AGE = 110;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const DOB_MESSAGES = {
  invalid: "La fecha de nacimiento no es válida.",
  future: "La fecha de nacimiento no puede ser posterior a hoy.",
  tooYoung: `Revisá el año de nacimiento: con esa fecha el alumno tendría menos de ${DOB_MIN_AGE} años.`,
  tooOld: `Revisá el año de nacimiento: con esa fecha el alumno tendría más de ${DOB_MAX_AGE} años.`,
} as const;

/** "YYYY-MM-DD" que existe en el calendario (rechaza 2026-02-31 y 2026-13-01). */
export function isRealIsoDate(value: string): boolean {
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

/** La misma fecha `years` años antes, como cadena ISO (el 29/02 cae en 28/02 si no existe). */
function yearsBefore(todayLocal: string, years: number): string {
  const year = Number(todayLocal.slice(0, 4)) - years;
  const candidate = `${String(year).padStart(4, "0")}${todayLocal.slice(4, 10)}`;
  return isRealIsoDate(candidate)
    ? candidate
    : `${String(year).padStart(4, "0")}-02-28`;
}

/**
 * El problema de una fecha de nacimiento, o null si es plausible. `todayLocal`
 * es la fecha local ("YYYY-MM-DD") contra la que se mide la edad.
 */
export function dateOfBirthProblem(
  dateOfBirth: string,
  todayLocal: string,
): string | null {
  if (!isRealIsoDate(dateOfBirth)) return DOB_MESSAGES.invalid;
  if (dateOfBirth > todayLocal) return DOB_MESSAGES.future;
  // Cumple DOB_MIN_AGE recién cuando su fecha queda en o antes de "hoy menos N años".
  if (dateOfBirth > yearsBefore(todayLocal, DOB_MIN_AGE))
    return DOB_MESSAGES.tooYoung;
  if (dateOfBirth <= yearsBefore(todayLocal, DOB_MAX_AGE + 1))
    return DOB_MESSAGES.tooOld;
  return null;
}

/**
 * Para el alta y la edición: null o vacío no se validan (sin fecha está
 * permitido). Tira 400 con un mensaje para el staff si la fecha no es plausible.
 */
export function assertPlausibleDateOfBirth(
  dateOfBirth: string | null | undefined,
  now: Date = new Date(),
): void {
  if (dateOfBirth === null || dateOfBirth === undefined || dateOfBirth === "")
    return;
  const problem = dateOfBirthProblem(
    dateOfBirth,
    todayInTz(DEFAULT_TENANT_TIMEZONE, now),
  );
  if (problem) throw new BadRequestError(problem);
}
