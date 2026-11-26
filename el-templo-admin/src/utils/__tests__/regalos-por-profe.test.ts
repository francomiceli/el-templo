// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, expect, it } from 'vitest';
import {
  overLegend,
  overSessionLine,
  overSessionsBadge,
  warnAfterSummary,
} from '../regalos-por-profe';

describe('overSessionsBadge', () => {
  it('singular con una sesión', () => {
    expect(overSessionsBadge(1, 3)).toBe('Más de 3 en 1 sesión');
  });

  it('plural con varias sesiones', () => {
    expect(overSessionsBadge(2, 3)).toBe('Más de 3 en 2 sesiones');
  });

  it('usa el umbral que recibe, no un 3 fijo', () => {
    expect(overSessionsBadge(4, 7)).toBe('Más de 7 en 4 sesiones');
  });
});

describe('overSessionLine', () => {
  it('día, fecha, hora y cantidad', () => {
    expect(overSessionLine({ sessionDate: '2026-11-23', startTime: '18:00', gifts: 5 })).toBe(
      'lun 23/11 18:00 · 5 regalos'
    );
  });

  it('sin hora (horario borrado) omite la hora', () => {
    expect(overSessionLine({ sessionDate: '2026-11-23', startTime: null, gifts: 4 })).toBe(
      'lun 23/11 · 4 regalos'
    );
  });

  it('recorta los segundos de la hora', () => {
    expect(overSessionLine({ sessionDate: '2026-11-22', startTime: '07:30:00', gifts: 4 })).toBe(
      'dom 22/11 07:30 · 4 regalos'
    );
  });

  it('singular con un regalo', () => {
    expect(overSessionLine({ sessionDate: '2026-11-24', startTime: '19:00', gifts: 1 })).toBe(
      'mar 24/11 19:00 · 1 regalo'
    );
  });
});

describe('warnAfterSummary', () => {
  it('el aviso sale desde el regalo siguiente al umbral', () => {
    expect(warnAfterSummary(3)).toBe(
      'El profe ve un aviso a partir del regalo número 4 de una sesión.'
    );
  });
});

describe('overLegend', () => {
  it('explica la marca con el umbral recibido', () => {
    expect(overLegend(3)).toBe('Marcamos al profe que dio más de 3 regalos en una misma sesión.');
  });
});
