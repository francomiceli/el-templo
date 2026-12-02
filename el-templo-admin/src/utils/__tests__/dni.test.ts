import { describe, expect, it } from 'vitest';
import { DNI_MAX_LENGTH, dniError, dniRule } from '../dni';

describe('dniError', () => {
  it('acepta DNI, pasaporte y NIE comunes', () => {
    for (const dni of ['30123456', 'AAB123456', 'X1234567L', '12.345.678']) {
      expect(dniError(dni)).toBeNull();
    }
  });

  it('vacío o null es válido (lo exige requiredRule, no esta regla)', () => {
    expect(dniError('')).toBeNull();
    expect(dniError('   ')).toBeNull();
    expect(dniError(null)).toBeNull();
    expect(dniError(undefined)).toBeNull();
  });

  it('un email pegado en el DNI (caso Sentry NODE-7A)', () => {
    expect(dniError('silvia@gmail.com')).toBe('Eso parece un email, no un DNI');
  });

  it('justo el máximo pasa; uno más no', () => {
    expect(dniError('1'.repeat(DNI_MAX_LENGTH))).toBeNull();
    expect(dniError('1'.repeat(DNI_MAX_LENGTH + 1))).toBe(`Máximo ${DNI_MAX_LENGTH} caracteres`);
  });

  it('cuenta los espacios (el PUT de socio guarda el valor sin recortar)', () => {
    expect(dniError(` ${'1'.repeat(DNI_MAX_LENGTH)}`)).toBe(`Máximo ${DNI_MAX_LENGTH} caracteres`);
  });
});

describe('dniRule', () => {
  it('true si es válido, el mensaje si no', () => {
    expect(dniRule('30123456')).toBe(true);
    expect(dniRule('a@b.com')).toBe('Eso parece un email, no un DNI');
  });
});
