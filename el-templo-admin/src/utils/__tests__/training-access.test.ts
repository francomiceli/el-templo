import { describe, expect, it } from 'vitest';
import {
  canAccessTraining,
  canReviewExercises3d,
  TRAINING_COACH_EMAILS,
  TRAINING_EXCLUSIVE_COACH_EMAIL,
} from '../trainingAccess';

describe('canAccessTraining', () => {
  it('el owner entra siempre, tenga el mail que tenga', () => {
    expect(canAccessTraining({ role: 'owner', email: 'cualquiera@test.com' })).toBe(true);
  });

  it('entran los planificadores de la lista (Fran y Luciano), sin importar mayúsculas', () => {
    expect(TRAINING_COACH_EMAILS).toEqual([
      TRAINING_EXCLUSIVE_COACH_EMAIL,
      'luchoeluengo@gmail.com',
    ]);
    for (const email of TRAINING_COACH_EMAILS) {
      expect(canAccessTraining({ role: 'coach', email })).toBe(true);
      expect(canAccessTraining({ role: 'coach', email: email.toUpperCase() })).toBe(true);
    }
  });

  it('un coach que no está en la lista no entra, ni un admin', () => {
    expect(canAccessTraining({ role: 'coach', email: 'otro-profe@test.com' })).toBe(false);
    expect(canAccessTraining({ role: 'admin', email: 'admin@test.com' })).toBe(false);
  });

  it('sin usuario o sin mail no entra', () => {
    expect(canAccessTraining(null)).toBe(false);
    expect(canAccessTraining(undefined)).toBe(false);
    expect(canAccessTraining({ role: 'coach', email: '' })).toBe(false);
  });
});

describe('canReviewExercises3d', () => {
  it('revisan el dueño y los admin', () => {
    expect(canReviewExercises3d({ role: 'owner', email: 'dueno@test.com' })).toBe(true);
    expect(canReviewExercises3d({ role: 'admin', email: 'admin@test.com' })).toBe(true);
  });

  it('revisan los profes planificadores de la lista', () => {
    for (const email of TRAINING_COACH_EMAILS) {
      expect(canReviewExercises3d({ role: 'coach', email })).toBe(true);
    }
  });

  it('no revisa un profe común, ni recepción, ni alguien sin sesión', () => {
    expect(canReviewExercises3d({ role: 'coach', email: 'otro-profe@test.com' })).toBe(false);
    expect(canReviewExercises3d({ role: 'recepcion', email: 'recepcion@test.com' })).toBe(false);
    expect(canReviewExercises3d(null)).toBe(false);
  });
});
