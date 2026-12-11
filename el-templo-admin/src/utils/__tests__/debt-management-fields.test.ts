// El admin no declara vitest (los tests siguen la convención pero no los corre CI):
// el import no resuelve en vue-tsc. Se silencia para no sumar a la línea base.
// @ts-expect-error TS2307 vitest no está instalado en el admin
import { describe, it, expect } from 'vitest';
import { buildDebtManagementFields, canManageDebtOnCharge } from '../debt-management-fields';

const base = {
  isPartialCharge: true,
  canManageDebt: true,
  debtPaymentMethod: 'transfer' as const,
  promisedPaymentDate: '2026-12-20',
};

describe('buildDebtManagementFields', () => {
  it('cobro parcial + rol que puede + ambos valores → manda los dos', () => {
    expect(buildDebtManagementFields(base)).toEqual({
      debtPaymentMethod: 'transfer',
      promisedPaymentDate: '2026-12-20',
    });
  });

  it('solo modo → no manda la fecha (ni null ni vacía)', () => {
    const out = buildDebtManagementFields({ ...base, promisedPaymentDate: null });
    expect(out).toEqual({ debtPaymentMethod: 'transfer' });
    expect('promisedPaymentDate' in out).toBe(false);
  });

  it('solo fecha → no manda el modo', () => {
    const out = buildDebtManagementFields({ ...base, debtPaymentMethod: null });
    expect(out).toEqual({ promisedPaymentDate: '2026-12-20' });
    expect('debtPaymentMethod' in out).toBe(false);
  });

  it('fecha vacía o solo espacios, o undefined → se trata como sin valor', () => {
    expect(buildDebtManagementFields({ ...base, promisedPaymentDate: '' })).toEqual({
      debtPaymentMethod: 'transfer',
    });
    expect(buildDebtManagementFields({ ...base, promisedPaymentDate: '  ' })).toEqual({
      debtPaymentMethod: 'transfer',
    });
    expect(
      buildDebtManagementFields({
        ...base,
        promisedPaymentDate: undefined,
        debtPaymentMethod: undefined,
      })
    ).toEqual({});
  });

  it('los tres modos de pago del saldo pasan tal cual', () => {
    for (const method of ['cash', 'transfer', 'card'] as const) {
      expect(
        buildDebtManagementFields({ ...base, debtPaymentMethod: method, promisedPaymentDate: null })
      ).toEqual({ debtPaymentMethod: method });
    }
  });

  it('cobro total (no parcial) → no manda nada aunque haya valores cargados', () => {
    expect(buildDebtManagementFields({ ...base, isPartialCharge: false })).toEqual({});
  });

  it('rol sin permiso (coach / recepción) → no manda nada aunque haya valores', () => {
    expect(buildDebtManagementFields({ ...base, canManageDebt: false })).toEqual({});
  });

  it('nada cargado → fragmento vacío (el body queda como siempre)', () => {
    expect(
      buildDebtManagementFields({ ...base, debtPaymentMethod: null, promisedPaymentDate: null })
    ).toEqual({});
  });
});

describe('canManageDebtOnCharge', () => {
  it('roles de caja (gestión, admin_sede, admin, owner) → pueden', () => {
    for (const role of ['gestion', 'admin_sede', 'admin', 'owner'] as const) {
      expect(canManageDebtOnCharge(role)).toBe(true);
    }
  });

  it('coach, recepción y sin sesión → no pueden', () => {
    expect(canManageDebtOnCharge('coach')).toBe(false);
    expect(canManageDebtOnCharge('recepcion')).toBe(false);
    expect(canManageDebtOnCharge(undefined)).toBe(false);
  });
});
