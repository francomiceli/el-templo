/**
 * Fase 223 (D-26): regla pura del código de invitación legible NOMBRE-APELLIDO.
 *
 * Hoja sin dependencias de base ni de otros módulos: es la única implementación
 * de la regla. El invariante "todo código de alumno lleva un guion" se conserva
 * (los códigos de partner no llevan guion), por eso quien no tiene un apellido
 * usable NO recibe código por nombre: `buildNameCodeBase` devuelve null.
 *
 * Quién recibe código por nombre (adultos) lo decide el servicio, no esta regla.
 */

/** Largo máximo de cada parte (nombre y apellido). */
export const NAME_CODE_PART_MAX = 10;

/** Mayor sufijo de desempate: `-99`. Con base de 21 el código mide 24. */
export const NAME_CODE_MAX_SUFFIX = 99;

/** Partículas que se unen al apellido que les sigue ("De Luca" es DELUCA). */
export const SURNAME_PARTICLES: ReadonlySet<string> = new Set([
  "DE",
  "DEL",
  "LA",
  "LAS",
  "LOS",
  "DI",
  "DA",
  "DAS",
  "DO",
  "DOS",
  "VAN",
  "VON",
  "SAN",
]);

/**
 * Pasa una palabra a mayúsculas sin tildes, ñ ni símbolos: solo `[A-Z0-9]`.
 * Lo que no tiene equivalente ASCII (otros alfabetos) se descarta.
 */
export function slugWord(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

/** Palabras normalizadas de un campo, partido por espacios y guiones. */
function slugWords(raw: string | null): string[] {
  if (raw === null) return [];
  return raw
    .split(/[\s-]+/)
    .map(slugWord)
    .filter((word) => word.length > 0);
}

/** Apellido: las partículas iniciales unidas a la primera palabra que no lo es. */
function surnamePart(words: string[]): string {
  const firstReal = words.findIndex((word) => !SURNAME_PARTICLES.has(word));
  // Si todas son partículas, se unen todas.
  const end = firstReal === -1 ? words.length : firstReal + 1;
  return words.slice(0, end).join("");
}

/**
 * Arma `NOMBRE-APELLIDO` con el primer nombre y el primer apellido. Devuelve
 * null si falta alguna de las dos partes o si queda vacía al normalizar.
 */
export function buildNameCodeBase(
  firstName: string | null,
  lastName: string | null,
): string | null {
  const firstWords = slugWords(firstName);
  const lastWords = slugWords(lastName);
  if (firstWords.length === 0 || lastWords.length === 0) return null;

  const first = firstWords[0].slice(0, NAME_CODE_PART_MAX);
  const last = surnamePart(lastWords).slice(0, NAME_CODE_PART_MAX);
  if (first.length === 0 || last.length === 0) return null;
  return `${first}-${last}`;
}

/**
 * Devuelve `base` si está libre. Si no, el primer `base-N` libre con N de 2 a
 * `NAME_CODE_MAX_SUFFIX`. Null si no queda ninguno.
 */
export function nextFreeNameCode(
  base: string,
  taken: ReadonlySet<string>,
): string | null {
  if (!taken.has(base)) return base;
  for (let n = 2; n <= NAME_CODE_MAX_SUFFIX; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return null;
}
