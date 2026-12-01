import { DEFAULT_BRANCH_TZ, todayInTz } from 'src/utils/tz'

/**
 * "Hoy" ("YYYY-MM-DD") en la zona de la sede del alumno.
 *
 * Regla de la fase 203 (D-08): sin perfil no hay zona real, y nunca se usa la zona por defecto como
 * si fuera dato (devuelve null y la pantalla espera). Un perfil que sí llegó pero no trae zona usa la
 * de la sede por defecto (`DEFAULT_BRANCH_TZ`).
 */
export function branchToday(
  profile: { branchTimezone?: string } | null | undefined,
  now: Date = new Date(),
): string | null {
  if (!profile) return null
  return todayInTz(profile.branchTimezone ?? DEFAULT_BRANCH_TZ, now)
}
