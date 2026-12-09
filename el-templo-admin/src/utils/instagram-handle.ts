/**
 * Cuenta de Instagram de una sede (fase 223, plan 05, D-16).
 *
 * Espejo de `normalizeInstagramHandle`
 * (el-templo-api/src/modules/share/instagram.ts): se recorta, se quita UNA
 * arroba inicial, vacío borra la cuenta y solo vale letras, números, punto y
 * guion bajo, hasta 30. Es solo comodidad para avisar antes de mandar: el
 * servidor valida de nuevo y manda su respuesta.
 *
 * Es el único lugar del admin con esta regla.
 */

export const INSTAGRAM_HANDLE_MAX = 30;

const HANDLE_RE = new RegExp(`^[A-Za-z0-9._]{1,${INSTAGRAM_HANDLE_MAX}}$`);

/** Recorta y quita una arroba inicial. Vacío queda como cadena vacía. */
export function cleanInstagramHandle(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
}

/**
 * Mensaje de error de la cuenta, o null si se puede guardar. Vacío es válido
 * (borra la cuenta). Una arroba sola NO lo es: el servidor la rechaza.
 */
export function instagramHandleError(raw: string): string | null {
  if (raw.trim() === '') return null;
  if (HANDLE_RE.test(cleanInstagramHandle(raw))) return null;
  return `Solo letras, números, punto y guion bajo, hasta ${INSTAGRAM_HANDLE_MAX} caracteres`;
}
