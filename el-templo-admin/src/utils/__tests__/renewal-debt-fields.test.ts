// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, it, expect } from 'vitest';
import { buildRenewalDebtFields } from '../renewal-debt-fields';

const base = {
  isPartialCharge: true,
  canManageDebt: true,
  debtPaymentMethod: 'transfer' as const,
  promisedPaymentDate: '2026-12-20',
};

describe('buildRenewalDebtFields', () => {
  it('cobro parcial + rol que puede + ambos valores → manda los dos', () => {
    expect(buildRenewalDebtFields(base)).toEqual({
      debtPaymentMethod: 'transfer',
      promisedPaymentDate: '2026-12-20',
    });
  });

  it('solo modo → no manda la fecha (ni null ni vacía)', () => {
    const out = buildRenewalDebtFields({ ...base, promisedPaymentDate: null });
    expect(out).toEqual({ debtPaymentMethod: 'transfer' });
    expect('promisedPaymentDate' in out).toBe(false);
  });

  it('solo fecha → no manda el modo', () => {
    const out = buildRenewalDebtFields({ ...base, debtPaymentMethod: null });
    expect(out).toEqual({ promisedPaymentDate: '2026-12-20' });
    expect('debtPaymentMethod' in out).toBe(false);
  });

  it('fecha vacía o solo espacios, o undefined → se trata como sin valor', () => {
    expect(buildRenewalDebtFields({ ...base, promisedPaymentDate: '' })).toEqual({
      debtPaymentMethod: 'transfer',
    });
    expect(buildRenewalDebtFields({ ...base, promisedPaymentDate: '  ' })).toEqual({
      debtPaymentMethod: 'transfer',
    });
    expect(
      buildRenewalDebtFields({
        ...base,
        promisedPaymentDate: undefined,
        debtPaymentMethod: undefined,
      })
    ).toEqual({});
  });

  it('los tres modos de pago del saldo pasan tal cual', () => {
    for (const method of ['cash', 'transfer', 'card'] as const) {
      expect(
        buildRenewalDebtFields({ ...base, debtPaymentMethod: method, promisedPaymentDate: null })
      ).toEqual({ debtPaymentMethod: method });
    }
  });

  it('cobro total (no parcial) → no manda nada aunque haya valores cargados', () => {
    expect(buildRenewalDebtFields({ ...base, isPartialCharge: false })).toEqual({});
  });

  it('rol sin permiso (coach / recepción) → no manda nada aunque haya valores', () => {
    expect(buildRenewalDebtFields({ ...base, canManageDebt: false })).toEqual({});
  });

  it('nada cargado → fragmento vacío (el body queda como siempre)', () => {
    expect(
      buildRenewalDebtFields({ ...base, debtPaymentMethod: null, promisedPaymentDate: null })
    ).toEqual({});
  });
});
