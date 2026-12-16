/**
 * Fase 228 (228-21, T-17, R-07): contexto que se le pone a Sentry para poder filtrar los errores de los
 * primeros días del camino nuevo. Función PURA: Sentry entra por parámetro (`sink`), este archivo no
 * importa el SDK de Sentry.
 *
 * Lo que se manda, y nada más:
 *  - usuario: solo el id numérico como texto. Nunca datos de contacto ni nombre (T-228-21-01).
 *  - `app_version`: versión de la app (etiqueta, no `release`). Solo si ya se conoce.
 *  - `camino`: `nuevo` si el servidor dijo que es alumno del camino nuevo, `viejo` en cualquier otro caso.
 *  - `primer_mes`: `si` si es del camino nuevo o la tarjeta de Mi Templo es el ping pong; `no` si no.
 */
import type { CaminoAuthInfo, CaminoCardKind } from 'src/types/camino'

export interface SentryContextSink {
  setUser(user: { id: string } | null): void
  setTag(key: string, value: string): void
}

export function applySentryUserContext(
  profile: { id: number; camino?: CaminoAuthInfo } | null,
  deps: { sentry: SentryContextSink; appVersion: string | null; card: CaminoCardKind | null },
): void {
  try {
    const { sentry, appVersion, card } = deps
    const nuevo = profile?.camino?.mode === 'nuevo'
    // Se arma un objeto nuevo con la única clave `id`: aunque el perfil traiga más campos, no viajan.
    sentry.setUser(profile ? { id: String(profile.id) } : null)
    if (appVersion !== null) sentry.setTag('app_version', appVersion)
    sentry.setTag('camino', nuevo ? 'nuevo' : 'viejo')
    sentry.setTag('primer_mes', nuevo || (profile !== null && card === 'pingpong') ? 'si' : 'no')
  } catch (err: unknown) {
    // Sentry no puede romper la app, y no se loguea con `createLogger()` porque su `error()` vuelve a
    // Sentry (bucle). Se traga en silencio a propósito.
    void err
  }
}
