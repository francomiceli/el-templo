import type { OlimpoPeriodKey } from 'src/types/agora'

/**
 * Fase 221 (D-20, Propuesta 14, D-29, DP-29): la dirección de Ágora que trae el aviso del lunes.
 *
 * El servidor manda el aviso con `route = /agora?semana=pasada&sedes=todas` y destino `mi_templo` (la app vieja no
 * conoce `/agora` y abre Mi Templo). La app nueva acepta SOLO dos formas: `/agora` y
 * `/agora?semana=(esta|pasada)&sedes=todas`. La validación es exacta y anclada (misma cautela que T-219-45 con la
 * ruta de un encuentro): cualquier otra variante se descarta y se abre lo de siempre.
 *
 * El aviso es de la tabla semanal (D-29, DP-40): el puesto que anuncia vale en "Aura de la semana", así que la tabla
 * se pide por su clave y no se deja que el servidor elija la primera. El nombre del parámetro (`semana`) es el del
 * aviso que ya existe y no cambia con la tabla mensual.
 */
export const AGORA_NOTICE_TABLE = 'semana'

const AGORA_PUSH_ROUTE_RE = /^\/agora(?:\?semana=(?:esta|pasada)&sedes=todas)?$/

/** `route` tiene exactamente una de las dos formas de dirección de Ágora que manda el servidor. */
export function isAgoraPushRoute(route: string): boolean {
  return AGORA_PUSH_ROUTE_RE.test(route)
}

function isPeriodKey(value: string): value is OlimpoPeriodKey {
  return value === 'esta' || value === 'pasada'
}

/**
 * Lee la query de Ágora (`route.query`). Devuelve qué dejar elegido en el Olimpo o `null` ante cualquier cosa que
 * no sea exactamente `semana=(esta|pasada)` y `sedes=todas` (el servidor valida igual la sede, T-221-77).
 */
export function parseAgoraDeepLink(
  query: unknown,
): { table: string; period: OlimpoPeriodKey; scope: 'todas' } | null {
  if (query === null || typeof query !== 'object' || Array.isArray(query)) return null
  const { semana, sedes } = query as Record<string, unknown>
  if (typeof semana !== 'string' || !isPeriodKey(semana)) return null
  if (sedes !== 'todas') return null
  return { table: AGORA_NOTICE_TABLE, period: semana, scope: 'todas' }
}
