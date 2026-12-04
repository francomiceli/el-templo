import { describe, it, expect } from 'vitest';
import { DOB_MESSAGES, dateOfBirthError } from 'src/utils/date-of-birth';

const TODAY = '2026-12-03';

describe('dateOfBirthError (réplica de la API, 2026-12-03)', () => {
  it('vacío es válido (lo exige otra regla) y un adulto pasa', () => {
    expect(dateOfBirthError('', TODAY)).toBeNull();
    expect(dateOfBirthError(null, TODAY)).toBeNull();
    expect(dateOfBirthError('1990-05-15', TODAY)).toBeNull();
  });

  it('el año del alta como año de nacimiento (el caso de prod)', () => {
    expect(dateOfBirthError('2026-04-28', TODAY)).toBe(DOB_MESSAGES.tooYoung);
  });

  it('futura, inexistente y de más de 110 años', () => {
    expect(dateOfBirthError('2026-12-04', TODAY)).toBe(DOB_MESSAGES.future);
    expect(dateOfBirthError('1990-02-31', TODAY)).toBe(DOB_MESSAGES.invalid);
    expect(dateOfBirthError('1111-01-01', TODAY)).toBe(DOB_MESSAGES.tooOld);
  });

  it('bordes de 10 y 110 años, iguales a los de la API', () => {
    expect(dateOfBirthError('2016-12-03', TODAY)).toBeNull();
    expect(dateOfBirthError('2016-12-04', TODAY)).toBe(DOB_MESSAGES.tooYoung);
    expect(dateOfBirthError('1915-12-04', TODAY)).toBeNull();
    expect(dateOfBirthError('1915-12-03', TODAY)).toBe(DOB_MESSAGES.tooOld);
  });
});
