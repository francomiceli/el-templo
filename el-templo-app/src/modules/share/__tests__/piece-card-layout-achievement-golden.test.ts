import { describe, expect, it } from 'vitest'
import { PIECE_RELIEF_IDS, layoutPieceCard } from '../piece-card-layout'
import { pieceCardOf } from '../piece-copy'
import type { PieceCard } from '../piece-copy'
import type { PieceInvite, PieceSpec } from '../types'
import { INVITE, NOTHING, NO_CODE, measure } from './helpers/piece-layout-helpers'

// Fase 232, plan 01: foto del layout de la hazaña SIN foto, sacada ANTES de tocar el código (D-06 y
// D-08: sin foto no cambia nada). Este snapshot no se regenera: si se pone rojo, el error está en el
// código nuevo.

function achievementCard(ref: number, value: string, unit: string): PieceCard {
  const spec: PieceSpec = {
    key: { kind: 'achievement', ref },
    content: { kicker: 'X', hero: { value, unit }, exercises: [], messageLead: 'Mirá' },
    invite: INVITE,
    auraOffer: null,
  }
  const card = pieceCardOf(spec)
  if (card.kind !== 'achievement') throw new Error('no es una hazaña')
  return card
}

const CARDS: [string, PieceCard][] = [
  ['sesiones', achievementCard(2000100, '100', 'SESIONES\nEN EL TEMPLO')],
  ['antigüedad', achievementCard(1000024, '2', 'AÑOS\nEN EL TEMPLO')],
  ['especiales', achievementCard(3000005, '5', 'ACTIVIDADES\nESPECIALES')],
  ['podio', achievementCard(4261130, '2', 'PODIO\nDE LA SEMANA')],
]

const INVITES: [string, PieceInvite][] = [
  ['con código', INVITE],
  ['sin código', NO_CODE],
  ['sin código ni cuenta', NOTHING],
]

describe('la hazaña sin foto no cambia (D-06, D-08)', () => {
  for (const [name, card] of CARDS) {
    for (const relief of PIECE_RELIEF_IDS) {
      for (const [inviteName, invite] of INVITES) {
        it(`${name}, ${relief}, ${inviteName}`, () => {
          expect(layoutPieceCard(card, invite, { photo: false, relief }, measure)).toMatchSnapshot()
        })
      }
    }
  }
})
