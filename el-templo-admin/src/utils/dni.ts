/**
 * Validación del DNI / documento en los formularios del admin.
 *
 * La columna `users.dni` es VARCHAR(20): un valor más largo hacía fallar el
 * UPDATE con "Data too long for column 'dni'" y el admin veía un 500 genérico
 * (Sentry NODE-7A, 2026-12-01: se pegó el email en el campo DNI). El API ahora
 * rechaza con 400 (`maxLength: 20`); esto avisa antes de guardar.
 *
 * Sin `maxlength` en el input a propósito: el navegador truncaría en silencio
 * un pegado largo (un email cortado a 20 caracteres se guardaría como DNI).
 */
export const DNI_MAX_LENGTH = 20;

/** Mensaje de error del DNI, o null si es válido. Vacío = válido (lo exige otra regla). */
export function dniError(value: string | null | undefined): string | null {
  const raw = value ?? '';
  if (raw.trim().length === 0) return null;
  if (raw.includes('@')) return 'Eso parece un email, no un DNI';
  // Largo crudo: el PUT de socio guarda el valor tal cual (sin trim) y el
  // `maxLength` del API cuenta los espacios.
  if (raw.length > DNI_MAX_LENGTH) return `Máximo ${DNI_MAX_LENGTH} caracteres`;
  return null;
}

/** Regla de Quasar (`:rules`) sobre `dniError`. */
export function dniRule(value: string | null | undefined): true | string {
  return dniError(value) ?? true;
}
