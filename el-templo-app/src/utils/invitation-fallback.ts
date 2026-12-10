/**
 * Salida de "Activar invitación" cuando quien invita no tiene lugar (Fase 224, D-11).
 *
 * ME-03: el servidor y la app no revelan si fue por cupo agotado o por membresía: un solo texto.
 * Pattern 5: la "primera sesión gratis" es la sesión de prueba de Reservas (elegibilidad que la app
 * ya carga), no una ruta aparte. Si la persona no puede tomarla (ex alumno, ya usó su prueba) o la
 * consulta falló, se le ofrecen los planes y el texto NO promete nada gratis (T-224-49).
 */

/** Motivos del servidor por los que quien invita no puede dar lugar. */
export const FALLBACK_REASONS = ['inviter_quota_exhausted', 'inviter_not_member'] as const

const FALLBACK_REASON_SET: ReadonlySet<string> = new Set(FALLBACK_REASONS)

export function isFallbackReason(reason: string | null | undefined): boolean {
  return !!reason && FALLBACK_REASON_SET.has(reason)
}

export interface FallbackView {
  headline: string
  note: string
  primary: { label: string; to: '/reservas' | '/planes' }
}

export function fallbackView(input: {
  inviterFirstName: string | null
  trial: { eligible: boolean; alreadyBooked: boolean } | null
}): FallbackView {
  const name = input.inviterFirstName?.trim()
  const who = name ? `${name} te invitó a entrenar en El Templo.` : 'Te invitaron a entrenar en El Templo.'
  const trial = input.trial

  if (trial && trial.alreadyBooked) {
    return {
      headline: 'Ya tenés tu primera sesión gratis reservada',
      note: `${who} La ves en Reservas.`,
      primary: { label: 'Ver mi reserva', to: '/reservas' },
    }
  }
  if (trial && trial.eligible) {
    return {
      headline: 'Tu primera sesión es gratis',
      note: `${who} Esta invitación no tiene lugar por ahora, pero podés venir igual a tu primera sesión gratis.`,
      primary: { label: 'Reservar mi primera sesión gratis', to: '/reservas' },
    }
  }
  return {
    headline: 'Esta invitación no tiene lugar por ahora',
    note: `${who} Podés empezar a entrenar en El Templo con alguno de los planes.`,
    primary: { label: 'Ver planes', to: '/planes' },
  }
}
