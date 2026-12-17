import { describe, it, expect } from 'vitest';
import { formatBucket, lastMonthOptions, monthRange, monthStart } from '../month-buckets';

// Mediodía local, lejos de los bordes del día.
const TODAY = new Date(2026, 11, 17, 12, 0, 0); // 17/12/2026

describe('monthStart', () => {
  it('el mes actual y los anteriores, cruzando el año', () => {
    expect(monthStart(0, TODAY)).toBe('2026-12-01');
    expect(monthStart(1, TODAY)).toBe('2026-11-01');
    expect(monthStart(12, TODAY)).toBe('2025-12-01');
  });
});

describe('formatBucket', () => {
  it('mes corto y año de dos cifras, con * si es provisional', () => {
    expect(formatBucket('2026-03', false)).toBe('mar 26');
    expect(formatBucket('2026-12', true)).toBe('dic 26*');
  });
});

describe('monthRange', () => {
  it('del primer día del mes al primero del siguiente', () => {
    expect(monthRange('2026-11')).toEqual({ dateFrom: '2026-11-01', dateTo: '2026-12-01' });
  });

  it('diciembre termina en enero del año siguiente', () => {
    expect(monthRange('2026-12')).toEqual({ dateFrom: '2026-12-01', dateTo: '2027-01-01' });
  });
});

describe('lastMonthOptions', () => {
  it('trae N meses, el actual primero', () => {
    const opts = lastMonthOptions(3, TODAY);
    expect(opts).toEqual([
      { label: 'dic 26', value: '2026-12' },
      { label: 'nov 26', value: '2026-11' },
      { label: 'oct 26', value: '2026-10' },
    ]);
  });
});
