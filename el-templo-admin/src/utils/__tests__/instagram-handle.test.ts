import { describe, expect, it } from 'vitest';
import {
  INSTAGRAM_HANDLE_MAX,
  cleanInstagramHandle,
  instagramHandleError,
} from '../instagram-handle';

describe('cleanInstagramHandle', () => {
  it('recorta espacios y quita una arroba inicial', () => {
    expect(cleanInstagramHandle('  @cuenta.uno  ')).toBe('cuenta.uno');
    expect(cleanInstagramHandle('cuenta_dos')).toBe('cuenta_dos');
  });

  it('quita solo una arroba', () => {
    expect(cleanInstagramHandle('@@cuenta')).toBe('@cuenta');
  });

  it('vacío o solo espacios queda vacío', () => {
    expect(cleanInstagramHandle('')).toBe('');
    expect(cleanInstagramHandle('   ')).toBe('');
  });
});

describe('instagramHandleError', () => {
  it('acepta letras, números, punto y guion bajo, con o sin arroba', () => {
    for (const ok of ['abc', 'A1.b_2', '@abc', ' @abc ', 'a'.repeat(INSTAGRAM_HANDLE_MAX)]) {
      expect(instagramHandleError(ok)).toBeNull();
    }
  });

  it('vacío es válido: borra la cuenta', () => {
    expect(instagramHandleError('')).toBeNull();
    expect(instagramHandleError('   ')).toBeNull();
  });

  it('rechaza espacios, símbolos, doble arroba y una arroba sola', () => {
    for (const bad of ['con espacio', 'ab-cd', 'ab!', '@@abc', '@', 'ñandú', 'a/b']) {
      expect(instagramHandleError(bad)).not.toBeNull();
    }
  });

  it('rechaza más de 30 caracteres', () => {
    expect(instagramHandleError('a'.repeat(INSTAGRAM_HANDLE_MAX + 1))).not.toBeNull();
    expect(instagramHandleError('@' + 'a'.repeat(INSTAGRAM_HANDLE_MAX + 1))).not.toBeNull();
  });
});
