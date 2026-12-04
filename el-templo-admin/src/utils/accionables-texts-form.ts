/**
 * Validación y comparación puras del formulario de textos de los accionables (fase 222, D-13, DP-9, DP-12).
 *
 * La API valida igual (plan 02): esto es solo ayuda para que gerencia vea el error antes de guardar.
 * Imports relativos: el test corre con el vitest de la API.
 */
import { ACCIONABLE_TEXT_LIMITS } from '../types/accionables';
import type { AccionableText } from '../types/accionables';

/** Errores legibles de un texto, en el orden en que aparecen en la pantalla. [] = se puede guardar. */
export function textErrors(text: AccionableText): string[] {
  const errors: string[] = [];

  const context = text.context.trim();
  if (context.length === 0) {
    errors.push('La línea de contexto es obligatoria');
  } else if (context.length > ACCIONABLE_TEXT_LIMITS.context) {
    errors.push(`La línea de contexto admite hasta ${ACCIONABLE_TEXT_LIMITS.context} caracteres`);
  }

  if (text.bullets.length !== ACCIONABLE_TEXT_LIMITS.bullets) {
    errors.push(`Tienen que ser ${ACCIONABLE_TEXT_LIMITS.bullets} viñetas`);
    return errors;
  }

  text.bullets.forEach((bullet, index) => {
    const label = `Viñeta ${index + 1}`;
    const lead = bullet.lead.trim();
    const body = bullet.body.trim();
    if (lead.length === 0) {
      errors.push(`${label}: el comienzo es obligatorio`);
    } else if (lead.length > ACCIONABLE_TEXT_LIMITS.lead) {
      errors.push(`${label}: el comienzo admite hasta ${ACCIONABLE_TEXT_LIMITS.lead} caracteres`);
    }
    if (body.length === 0) {
      errors.push(`${label}: el resto es obligatorio`);
    } else if (body.length > ACCIONABLE_TEXT_LIMITS.body) {
      errors.push(`${label}: admite hasta ${ACCIONABLE_TEXT_LIMITS.body} caracteres`);
    }
  });

  return errors;
}

/** Dos textos son iguales si coinciden el contexto y cada viñeta, sin contar espacios de los bordes. */
export function textsEqual(a: AccionableText, b: AccionableText): boolean {
  if (a.context.trim() !== b.context.trim()) return false;
  if (a.bullets.length !== b.bullets.length) return false;
  return a.bullets.every((bullet, i) => {
    const other = b.bullets[i];
    return bullet.lead.trim() === other.lead.trim() && bullet.body.trim() === other.body.trim();
  });
}

/** Copia profunda: el borrador del editor no toca el texto que vino de la API. */
export function cloneText(text: AccionableText): AccionableText {
  return {
    context: text.context,
    bullets: text.bullets.map((bullet) => ({ lead: bullet.lead, body: bullet.body })),
  };
}
