/**
 * Resolución pura de los deep links que abren la app (fase 119 trial, fase 224 invitación).
 *
 * Sin imports de Capacitor ni del router: el sistema operativo entrega la URL, y esta función
 * decide a qué ruta interna va. Es la única puerta: nada de la URL se usa tal cual.
 */
import { INVITATION_CODE_MAX_LENGTH } from 'src/utils/invitation-code'

export type DeepLinkKind = 'trial' | 'invitation'

export interface ResolvedDeepLink {
  kind: DeepLinkKind
  route: string
}

/**
 * Únicos parámetros de la URL que sobreviven en un link de invitación: la pieza que lo originó
 * (qué se compartió). Cualquier otro (`next`, `redirect`, …) se descarta: nunca un redirect abierto.
 */
export const INVITATION_DEEP_LINK_QUERY_KEYS = ['utm_campaign', 'utm_content'] as const

export const TRIAL_DEEP_LINK_PATH = '/r/trial'
export const TRIAL_TARGET_ROUTE = '/reservas?trial=1'

const INVITATION_PATH_PATTERN = new RegExp(
  `^/invitacion/([A-Za-z0-9-]{1,${INVITATION_CODE_MAX_LENGTH}})/?$`,
)
const INVITATION_QUERY_VALUE_PATTERN = /^[a-z0-9-]{1,40}$/

/** Devuelve la ruta interna a la que lleva la URL, o null si no es un deep link reconocido. */
export function resolveDeepLink(url: string): ResolvedDeepLink | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }

  if (parsed.pathname.startsWith(TRIAL_DEEP_LINK_PATH)) {
    return { kind: 'trial', route: TRIAL_TARGET_ROUTE }
  }

  const match = INVITATION_PATH_PATTERN.exec(parsed.pathname)
  if (!match) return null

  const code = (match[1] ?? '').toUpperCase()
  const kept: string[] = []
  for (const key of INVITATION_DEEP_LINK_QUERY_KEYS) {
    const value = parsed.searchParams.get(key)
    if (value !== null && INVITATION_QUERY_VALUE_PATTERN.test(value)) {
      kept.push(`${key}=${value}`)
    }
  }

  const query = kept.length > 0 ? `?${kept.join('&')}` : ''
  return { kind: 'invitation', route: `/invitacion/${code}${query}` }
}
