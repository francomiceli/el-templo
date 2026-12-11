import { coinMetalOf } from './achievement-coin'
import type { CoinMetal } from './achievement-coin'
import { coinFace, coinMetalValue, noticeCopy } from './achievement-copy'
import { achievementFamilyOf, medalKeyOfFamily } from './achievement-types'
import type { AchievementsData, MedalKey } from './achievement-types'

// Fase 226 (plan 15, D-21): los datos del aviso a pantalla completa de UNA hazaña nueva. Puro: sin
// estado, sin red, sin DOM. Una hazaña por llamada: la fase 227 podrá armar varios avisos (uno por
// hazaña pendiente) con la misma función y mostrarlos en un carrusel.
//
// El servidor solo dice QUÉ `ref` toca; acá se verifica contra las hazañas del alumno (T-226-31): solo
// el escalón actual (su `shareRef`) o un podio de `recent`. Sin `canShare` (los menores) no hay aviso
// (D-20, T-226-14).

export interface AchievementNotice {
  ref: number
  medalKey: MedalKey
  metal: CoinMetal
  /** La contramarca de la moneda; null en el podio (no lleva número). */
  face: { value: string; unit: string } | null
  kicker: string
  title: string
  name: string
  body: string
  note: string | null
  later: string
  /** El «+N» del botón; null si el servidor no confirmó un monto (no se promete Aura). */
  aura: number | null
}

/** Cobre el primer puesto, bronce el segundo y el tercero: igual que la pieza que se comparte. */
function podiumMetal(place: number): CoinMetal {
  return place === 1 ? 'cobre' : 'bronce'
}

/** El Aura que se muestra: solo un monto positivo que mandó el servidor. */
function auraOf(auraPerShare: number | null): number | null {
  return auraPerShare !== null && auraPerShare > 0 ? auraPerShare : null
}

/**
 * Los datos del aviso de la hazaña `ref`, o null si no corresponde mostrarla: el alumno no puede
 * compartir, el `ref` está mal formado, no es el escalón actual de su moneda o no es uno de sus
 * podios recientes.
 */
export function achievementNoticeOf(ref: number, data: AchievementsData): AchievementNotice | null {
  if (!data.canShare) return null
  const family = achievementFamilyOf(ref)
  if (family === null) return null
  const key = medalKeyOfFamily(family)
  const aura = auraOf(data.auraPerShare)
  const copy = noticeCopy(key, data.medals, ref, aura)
  if (copy === null) return null

  if (key === 'podium') {
    const item = data.medals.podium.recent.find((p) => p.ref === ref)
    if (item === undefined) return null
    return { ref, medalKey: key, metal: podiumMetal(item.place), face: null, ...copy, aura }
  }

  // Tres monedas de escalón: solo el escalón ACTUAL se puede avisar.
  if (data.medals[key].shareRef !== ref) return null
  return {
    ref,
    medalKey: key,
    metal: coinMetalOf(key, coinMetalValue(key, data.medals)),
    face: coinFace(key, data.medals),
    ...copy,
    aura,
  }
}
