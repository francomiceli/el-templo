import type { AdminUser } from 'src/types/admin';

/**
 * Email of the original planning coach (Fran). Mirrors the backend
 * TRAINING_EXCLUSIVE_COACH_EMAIL in el-templo-api/src/modules/shared/permissions.ts.
 */
export const TRAINING_EXCLUSIVE_COACH_EMAIL = 'Scaine7@hotmail.com';

/**
 * Emails of the coaches ("planificadores") allowed into the Entrenamiento admin
 * surface (Sesiones, Programador, Ejercicios, Árbol). Identified by email rather
 * than user.id because the email is stable across environments, whereas the
 * numeric id differs between local / staging / prod. Mirrors the backend
 * TRAINING_COACH_EMAILS in el-templo-api/src/modules/shared/permissions.ts —
 * keep both lists identical (the API is the real gate; this one only decides
 * what the admin shows).
 *
 * 2026-12-21: se suma Luciano Luengo como planificador.
 */
export const TRAINING_COACH_EMAILS: readonly string[] = [
  TRAINING_EXCLUSIVE_COACH_EMAIL,
  'luchoeluengo@gmail.com',
];

const TRAINING_COACH_EMAILS_LOWER = new Set(
  TRAINING_COACH_EMAILS.map((email) => email.toLowerCase())
);

/**
 * Whether a user may see/enter the Entrenamiento surface. Owners always retain
 * full access; among the rest, only the planning coaches in TRAINING_COACH_EMAILS.
 */
export function canAccessTraining(
  user: Pick<AdminUser, 'role' | 'email'> | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'owner') return true;
  return !!user.email && TRAINING_COACH_EMAILS_LOWER.has(user.email.toLowerCase());
}

/**
 * Quién revisa los ejercicios con cuerpo 3D (pasa / no pasa): el dueño y los admin, más los
 * profes planificadores de TRAINING_COACH_EMAILS (Fran y Luciano). Espejo de
 * `canReviewExercises3d` en el-templo-api/src/modules/shared/permissions.ts: el API es el filtro
 * real, este solo decide qué muestra el admin.
 */
export function canReviewExercises3d(
  user: Pick<AdminUser, 'role' | 'email'> | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return canAccessTraining(user);
}
