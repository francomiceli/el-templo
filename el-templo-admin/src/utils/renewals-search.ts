/**
 * Buscador de las pestañas Renovaciones y Sin asistencia (Reportes).
 *
 * La lista de vencimientos llega entera al navegador, así que la búsqueda se
 * resuelve acá, sobre las filas ya cargadas: nunca trae alumnos que no estén
 * en el rango de vencimientos que se está mirando.
 *
 * Misma regla que la lista de alumnos: cada palabra tiene que aparecer en el
 * nombre (sin importar mayúsculas ni acentos) o, si son números, en el
 * teléfono (sin importar cómo esté escrito).
 */

/** Mínimo de dígitos para buscar por teléfono — igual que en el servidor. */
const PHONE_SEARCH_MIN_DIGITS = 3;

export interface RenewalSearchable {
  memberName: string;
  phone: string | null;
  /** Sin asistencia no lo trae: se busca solo en `phone`. */
  phoneE164?: string | null;
}

/** Minúsculas y sin acentos, para comparar nombres. */
export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function phoneDigits(token: string): string | null {
  if (!/^[\d+\-().]+$/.test(token)) return null;
  const digits = token.replace(/\D/g, '');
  return digits.length >= PHONE_SEARCH_MIN_DIGITS ? digits : null;
}

export function matchesRenewalSearch(row: RenewalSearchable, search: string | null): boolean {
  const tokens = normalizeSearchText(search ?? '')
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return true;

  const name = normalizeSearchText(row.memberName);
  const phones = [row.phone, row.phoneE164].map((phone) => (phone ?? '').replace(/\D/g, ''));

  return tokens.every((token) => {
    if (name.includes(token)) return true;
    const digits = phoneDigits(token);
    return digits !== null && phones.some((phone) => phone.includes(digits));
  });
}

export function filterRenewalsBySearch<T extends RenewalSearchable>(
  rows: T[],
  search: string | null
): T[] {
  if (normalizeSearchText(search ?? '') === '') return rows;
  return rows.filter((row) => matchesRenewalSearch(row, search));
}
