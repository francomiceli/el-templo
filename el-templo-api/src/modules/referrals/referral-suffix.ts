// Module: referrals — sufijo del código de invitación (fase 224, D-07).
//
// El código impreso es `PREFIJO-XXXX` (p. ej. FRAN-7K2Q). El prefijo sale del
// nombre y se adivina fácil: el sufijo es lo único no adivinable del código.
// Por eso sale de `crypto.randomInt` y no de un generador no criptográfico.
// La unicidad la sigue garantizando el UNIQUE de users.referral_code con
// reintento (service.ts).

import { randomInt } from "node:crypto";

/** Alfabeto del sufijo aleatorio. */
export const SUFFIX_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
/** Largo del sufijo. */
export const SUFFIX_LENGTH = 4;

/**
 * Sufijo aleatorio de `SUFFIX_LENGTH` caracteres A-Z0-9.
 * `pick(max)` devuelve un entero en [0, max): inyectable para tests.
 */
export function randomReferralSuffix(
  pick: (max: number) => number = randomInt,
): string {
  let out = "";
  for (let i = 0; i < SUFFIX_LENGTH; i++) {
    out += SUFFIX_ALPHABET[pick(SUFFIX_ALPHABET.length)];
  }
  return out;
}
