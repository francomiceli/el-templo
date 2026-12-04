// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, expect, it } from 'vitest';
import type { AccionableText } from '../../types/accionables';
import { ACCIONABLE_TEXT_LIMITS } from '../../types/accionables';
import { cloneText, textErrors, textsEqual } from '../accionables-texts-form';

function validText(): AccionableText {
  return {
    context: 'Es su primera vez.',
    bullets: [
      { lead: 'Al llegar', body: 'preguntale qué lo trae.' },
      { lead: 'Durante la clase', body: 'dale ejercicios simples.' },
      { lead: 'Al terminar', body: 'preguntale cómo se sintió.' },
    ],
  };
}

describe('textErrors', () => {
  it('un texto válido no tiene errores', () => {
    expect(textErrors(validText())).toEqual([]);
  });

  it('acepta el contexto justo en el límite', () => {
    const t = validText();
    t.context = 'a'.repeat(ACCIONABLE_TEXT_LIMITS.context);
    expect(textErrors(t)).toEqual([]);
  });

  it('contexto vacío o solo espacios es obligatorio', () => {
    const t = validText();
    t.context = '   ';
    expect(textErrors(t)).toEqual(['La línea de contexto es obligatoria']);
    t.context = '';
    expect(textErrors(t)).toEqual(['La línea de contexto es obligatoria']);
  });

  it('contexto de 161 caracteres pasa el límite de 160', () => {
    const t = validText();
    t.context = 'a'.repeat(161);
    expect(textErrors(t)).toEqual(['La línea de contexto admite hasta 160 caracteres']);
  });

  it('el espacio de los bordes no cuenta para el límite (el servidor recorta)', () => {
    const t = validText();
    t.context = `  ${'a'.repeat(160)}  `;
    expect(textErrors(t)).toEqual([]);
  });

  it('comienzo vacío en la viñeta 2', () => {
    const t = validText();
    t.bullets[1].lead = '  ';
    expect(textErrors(t)).toEqual(['Viñeta 2: el comienzo es obligatorio']);
  });

  it('resto vacío en la viñeta 1', () => {
    const t = validText();
    t.bullets[0].body = '';
    expect(textErrors(t)).toEqual(['Viñeta 1: el resto es obligatorio']);
  });

  it('comienzo de 41 caracteres pasa el límite de 40', () => {
    const t = validText();
    t.bullets[0].lead = 'a'.repeat(41);
    expect(textErrors(t)).toEqual(['Viñeta 1: el comienzo admite hasta 40 caracteres']);
  });

  it('resto de 281 caracteres en la viñeta 3 pasa el límite de 280', () => {
    const t = validText();
    t.bullets[2].body = 'a'.repeat(281);
    expect(textErrors(t)).toEqual(['Viñeta 3: admite hasta 280 caracteres']);
  });

  it('junta todos los errores, en orden', () => {
    const t = validText();
    t.context = '';
    t.bullets[0].lead = '';
    t.bullets[2].body = 'a'.repeat(281);
    expect(textErrors(t)).toEqual([
      'La línea de contexto es obligatoria',
      'Viñeta 1: el comienzo es obligatorio',
      'Viñeta 3: admite hasta 280 caracteres',
    ]);
  });

  it('avisa si no hay exactamente 3 viñetas', () => {
    const t = validText();
    t.bullets = t.bullets.slice(0, 2);
    expect(textErrors(t)).toEqual(['Tienen que ser 3 viñetas']);
  });
});

describe('textsEqual', () => {
  it('textos idénticos son iguales', () => {
    expect(textsEqual(validText(), validText())).toBe(true);
  });

  it('ignora espacios de los bordes', () => {
    const b = validText();
    b.context = `  ${b.context}  `;
    b.bullets[1].lead = ` ${b.bullets[1].lead} `;
    b.bullets[2].body = `${b.bullets[2].body}  `;
    expect(textsEqual(validText(), b)).toBe(true);
  });

  it('detecta un cambio en el contexto', () => {
    const b = validText();
    b.context = 'Otra cosa.';
    expect(textsEqual(validText(), b)).toBe(false);
  });

  it('detecta un cambio en el comienzo o en el resto de cualquier viñeta', () => {
    for (let i = 0; i < 3; i++) {
      const lead = validText();
      lead.bullets[i].lead = 'Otro';
      expect(textsEqual(validText(), lead)).toBe(false);
      const body = validText();
      body.bullets[i].body = 'otro resto';
      expect(textsEqual(validText(), body)).toBe(false);
    }
  });

  it('distinta cantidad de viñetas no es igual', () => {
    const b = validText();
    b.bullets = b.bullets.slice(0, 2);
    expect(textsEqual(validText(), b)).toBe(false);
  });
});

describe('cloneText', () => {
  it('es una copia profunda: cambiar la copia no cambia el original', () => {
    const original = validText();
    const copy = cloneText(original);
    expect(copy).toEqual(original);
    copy.context = 'cambiado';
    copy.bullets[0].lead = 'cambiado';
    expect(original.context).toBe('Es su primera vez.');
    expect(original.bullets[0].lead).toBe('Al llegar');
  });
});
