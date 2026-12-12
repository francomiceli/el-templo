// Fase 227 (plan 13; D-05, D-06): lo que recibe el carrusel de la tanda por cada aviso. Un aviso es una
// hazaña (se dibuja con su aviso de la 226) o un período (semana o mes, con la pieza ya compuesta y los
// textos ya armados por `period-notice.ts`). Solo tipos: sin Vue, sin stores, sin red.
import type { PieceKey } from './types'
import type { AchievementNotice } from './achievement-notice'

/** Un aviso de la tanda, ya preparado para dibujarse. `shared` marca el que ya se compartió. */
export type BatchItem =
  | { type: 'achievement'; key: PieceKey; notice: AchievementNotice; shared: boolean }
  | {
      type: 'period'
      key: PieceKey
      imageUrl: string
      title: string
      body: string
      aura: number | null
      shared: boolean
    }
