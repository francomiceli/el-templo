/**
 * Formato de Analíticas → Comunidad. Solo presentación: ninguna regla de negocio (los
 * porcentajes, las marcas y los ajustes los calcula la API).
 */

/** Entero con separador de miles es-AR: 1.234. */
export function formatCount(value: number): string {
  return value.toLocaleString('es-AR');
}

/** "44 %" a partir del `pct` que mandó la API; sin casos (`null`) dice "sin casos". */
export function formatPct(pct: number | null): string {
  return pct === null ? 'sin casos' : `${formatCount(pct)} %`;
}

/** Minúsculas y sin tildes, para buscar por nombre sin importar cómo se escribió. */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
