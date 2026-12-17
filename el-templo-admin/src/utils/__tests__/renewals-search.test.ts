import { describe, expect, it } from 'vitest';
import {
  filterRenewalsBySearch,
  matchesRenewalSearch,
  normalizeSearchText,
  type RenewalSearchable,
} from '../renewals-search';

const jose: RenewalSearchable = {
  memberName: 'José Ángel Núñez',
  phone: '223 555-1234',
  phoneE164: '+5492235551234',
};
const maria: RenewalSearchable = {
  memberName: 'María Podestá',
  phone: null,
  phoneE164: null,
};

describe('normalizeSearchText', () => {
  it('pasa a minúsculas, saca acentos y espacios de los bordes', () => {
    expect(normalizeSearchText('  JOSÉ Núñez ')).toBe('jose nunez');
  });
});

describe('matchesRenewalSearch', () => {
  it('sin texto (vacío, espacios o null) deja pasar todo', () => {
    for (const search of ['', '   ', null]) {
      expect(matchesRenewalSearch(jose, search)).toBe(true);
      expect(matchesRenewalSearch(maria, search)).toBe(true);
    }
  });

  it('busca por nombre sin importar mayúsculas ni acentos', () => {
    expect(matchesRenewalSearch(jose, 'jose')).toBe(true);
    expect(matchesRenewalSearch(jose, 'NUÑEZ')).toBe(true);
    expect(matchesRenewalSearch(jose, 'nunez')).toBe(true);
    expect(matchesRenewalSearch(maria, 'podesta')).toBe(true);
    expect(matchesRenewalSearch(maria, 'Podestá')).toBe(true);
    expect(matchesRenewalSearch(maria, 'jose')).toBe(false);
  });

  it('con varias palabras tienen que aparecer todas, en cualquier orden', () => {
    expect(matchesRenewalSearch(jose, 'nuñez jose')).toBe(true);
    expect(matchesRenewalSearch(jose, 'jose podesta')).toBe(false);
  });

  it('busca por teléfono sin importar cómo esté escrito', () => {
    expect(matchesRenewalSearch(jose, '5551234')).toBe(true);
    expect(matchesRenewalSearch(jose, '555-1234')).toBe(true);
    expect(matchesRenewalSearch(jose, '223 555')).toBe(true);
    expect(matchesRenewalSearch(jose, '+549223')).toBe(true);
    expect(matchesRenewalSearch(jose, '999')).toBe(false);
  });

  it('menos de tres números no alcanza para buscar por teléfono', () => {
    expect(matchesRenewalSearch(jose, '55')).toBe(false);
  });

  it('un alumno sin teléfono no aparece al buscar números', () => {
    expect(matchesRenewalSearch(maria, '555')).toBe(false);
  });

  it('combina nombre y teléfono', () => {
    expect(matchesRenewalSearch(jose, 'jose 1234')).toBe(true);
    expect(matchesRenewalSearch(jose, 'jose 9999')).toBe(false);
  });
});

describe('filterRenewalsBySearch', () => {
  it('sin texto devuelve la misma lista', () => {
    const rows = [jose, maria];
    expect(filterRenewalsBySearch(rows, '')).toBe(rows);
    expect(filterRenewalsBySearch(rows, null)).toBe(rows);
  });

  it('con texto deja solo los que coinciden', () => {
    expect(filterRenewalsBySearch([jose, maria], 'pode')).toEqual([maria]);
    expect(filterRenewalsBySearch([jose, maria], 'zzz')).toEqual([]);
  });
});

describe('Sin asistencia (filas sin phoneE164, 2026-12-17)', () => {
  const ausente = {
    userId: 7,
    memberName: 'Sofía Ariaudo',
    phone: '+54 9 223 444-5566',
    firstMonthDay: null,
  };
  const nuevo = { userId: 8, memberName: 'Iñaki Pérez', phone: null, firstMonthDay: 3 };

  it('busca por nombre y por el teléfono que trae la fila', () => {
    expect(matchesRenewalSearch(ausente, 'sofia')).toBe(true);
    expect(matchesRenewalSearch(ausente, '4445566')).toBe(true);
    expect(matchesRenewalSearch(nuevo, 'inaki')).toBe(true);
    expect(matchesRenewalSearch(nuevo, '4445566')).toBe(false);
  });

  it('conserva los campos de la fila y filtra las dos listas por igual', () => {
    const hits = filterRenewalsBySearch([ausente, nuevo], 'perez');
    expect(hits).toEqual([nuevo]);
    expect(hits[0].firstMonthDay).toBe(3);
  });
});
