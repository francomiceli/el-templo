import { describe, it, expect } from 'vitest'
import { achievementNoticeOf } from '../achievement-notice'
import { coinFace } from '../achievement-copy'
import type {
  AchievementCountMedal,
  AchievementPodiumItem,
  AchievementStepMedal,
  AchievementsData,
} from '../achievement-types'

// Fase 226, plan 15 (D-20, D-21): los datos del aviso de UNA hazaña nueva. Se prueban con los
// alumnos del sketch 059 armados a mano, con los números que mandaría el servidor.

function stepMedal(over: Partial<AchievementStepMedal>): AchievementStepMedal {
  return {
    step: null,
    nextStep: null,
    missing: null,
    shareRef: null,
    shared: false,
    isNew: false,
    ...over,
  }
}

function countMedal(count: number, over: Partial<AchievementStepMedal>): AchievementCountMedal {
  return { ...stepMedal(over), count }
}

const WEEK_PODIUM: AchievementPodiumItem = {
  ref: 4261130,
  kind: 'week',
  start: '2026-11-30',
  end: '2026-12-06',
  place: 2,
  shared: false,
  isNew: true,
}

const MONTH_PODIUM: AchievementPodiumItem = {
  ref: 5002611,
  kind: 'month',
  start: '2026-11-01',
  end: '2026-11-30',
  place: 1,
  shared: false,
  isNew: true,
}

function dataOf(medals: AchievementsData['medals'], over?: Partial<AchievementsData>) {
  const data: AchievementsData = {
    eligible: true,
    canShare: true,
    podiumsEnabled: true,
    auraPerShare: 2,
    today: '2026-12-10',
    medals,
    ...over,
  }
  return data
}

/** Sofía: 25 meses, 130 sesiones (escalón 100), 3 especiales, 4 podios. */
const medalsTodo = (): AchievementsData['medals'] => ({
  tenure: {
    ...stepMedal({ step: 24, nextStep: 36, missing: 11, shareRef: 1000024 }),
    months: 25,
  },
  sessions: countMedal(130, { step: 100, nextStep: 150, missing: 20, shareRef: 2000100 }),
  specials: countMedal(3, { step: 1, nextStep: 5, missing: 2, shareRef: 3000001 }),
  podium: { count: 4, recent: [WEEK_PODIUM, MONTH_PODIUM] },
})

/** Tomás: 62 sesiones (escalón 50). */
const medalsIntermedio = (): AchievementsData['medals'] => ({
  tenure: { ...stepMedal({ step: 6, nextStep: 12, missing: 6, shareRef: 1000006 }), months: 6 },
  sessions: countMedal(62, { step: 50, nextStep: 100, missing: 38, shareRef: 2000050 }),
  specials: countMedal(0, { nextStep: 1, missing: 1 }),
  podium: { count: 1, recent: [MONTH_PODIUM] },
})

describe('achievementNoticeOf: una moneda de escalón', () => {
  it('sesiones: el aviso de la sesión 100 con todos sus datos', () => {
    const data = dataDe()
    const notice = achievementNoticeOf(2000100, data)
    expect(notice).toEqual({
      ref: 2000100,
      medalKey: 'sessions',
      metal: 'cobre',
      face: { value: '100', unit: '' },
      kicker: 'NUEVA HAZAÑA',
      title: '100 sesiones',
      name: 'La Tenaz',
      body: 'Llegaste a 100 sesiones en El Templo. Compartila y sumá Aura.',
      note: 'Contamos desde mayo de 2026.',
      later: 'Ahora no',
      aura: 2,
    })
  })

  it('el Aura del botón es el auraPerShare del servidor, no un número escrito', () => {
    const notice = achievementNoticeOf(2000100, dataDe({ auraPerShare: 5 }))
    expect(notice?.aura).toBe(5)
  })

  it('un escalón de sesiones bajo 100 va en bronce', () => {
    const data = dataOf(medalsIntermedio())
    const notice = achievementNoticeOf(2000050, data)
    expect(notice?.metal).toBe('bronce')
    expect(notice?.face).toEqual({ value: '50', unit: '' })
    expect(notice?.title).toBe('50 sesiones')
  })

  it('un ref de sesiones que no es el escalón actual da null (T-226-31)', () => {
    const data = dataOf({
      ...medalsIntermedio(),
      sessions: countMedal(130, { step: 100, nextStep: 150, missing: 20, shareRef: 2000100 }),
    })
    expect(achievementNoticeOf(2000050, data)).toBeNull()
    expect(achievementNoticeOf(2000025, data)).toBeNull()
  })

  it('un ref de sesiones sin escalón ganado da null', () => {
    const data = dataOf({
      ...medalsIntermedio(),
      sessions: countMedal(7, { nextStep: 25, missing: 18 }),
    })
    expect(achievementNoticeOf(2000025, data)).toBeNull()
  })

  it('antigüedad: la moneda y su contramarca son las de coinFace', () => {
    const data = dataDe()
    const notice = achievementNoticeOf(1000024, data)
    expect(notice?.medalKey).toBe('tenure')
    expect(notice?.name).toBe('La Histórica')
    expect(notice?.metal).toBe('cobre')
    expect(notice?.face).toEqual(coinFace('tenure', data.medals))
    expect(notice?.note).toBeNull()
  })

  it('especiales: la contramarca lleva la cantidad y el aviso nombra la actividad', () => {
    const data = dataDe()
    const notice = achievementNoticeOf(3000001, data)
    expect(notice?.medalKey).toBe('specials')
    expect(notice?.metal).toBe('bronce')
    expect(notice?.face).toEqual({ value: '×3', unit: '' })
    expect(notice?.title).toBe('1 actividad especial')
    expect(notice?.name).toBe('La Aventurera')
    expect(notice?.note).toBeNull()
  })
})

describe('achievementNoticeOf: un podio', () => {
  it('el podio de la semana: sin contramarca, título y texto del período', () => {
    const notice = achievementNoticeOf(WEEK_PODIUM.ref, dataDe())
    expect(notice).not.toBeNull()
    expect(notice?.medalKey).toBe('podium')
    expect(notice?.face).toBeNull()
    expect(notice?.title).toBe('Podio de la semana')
    expect(notice?.name).toBe('La Olímpica')
    expect(notice?.body).toContain('2.º')
    expect(notice?.body).toContain('del 30 de noviembre al 6 de diciembre')
    expect(notice?.note).toBeNull()
    expect(notice?.aura).toBe(2)
  })

  it('el metal sale del puesto: el 1.º en cobre y el 2.º en bronce', () => {
    const data = dataDe()
    expect(achievementNoticeOf(MONTH_PODIUM.ref, data)?.metal).toBe('cobre')
    expect(achievementNoticeOf(WEEK_PODIUM.ref, data)?.metal).toBe('bronce')
    expect(achievementNoticeOf(MONTH_PODIUM.ref, data)?.title).toBe('Podio del mes')
  })

  it('un podio que no está en recent da null (T-226-31)', () => {
    const data = dataOf(medalsIntermedio())
    expect(achievementNoticeOf(WEEK_PODIUM.ref, data)).toBeNull()
    expect(achievementNoticeOf(4261123, dataDe())).toBeNull()
  })
})

describe('achievementNoticeOf: cuando no corresponde mostrar', () => {
  it('un menor (canShare en false) no ve el aviso (D-20, T-226-14)', () => {
    const data = dataDe({ canShare: false })
    expect(achievementNoticeOf(2000100, data)).toBeNull()
    expect(achievementNoticeOf(WEEK_PODIUM.ref, data)).toBeNull()
  })

  it('un ref mal formado da null', () => {
    const data = dataDe()
    expect(achievementNoticeOf(7, data)).toBeNull()
    expect(achievementNoticeOf(0, data)).toBeNull()
    expect(achievementNoticeOf(-2000100, data)).toBeNull()
    expect(achievementNoticeOf(2000100.5, data)).toBeNull()
    expect(achievementNoticeOf(Number.NaN, data)).toBeNull()
    expect(achievementNoticeOf(6000001, data)).toBeNull()
  })
})

describe('achievementNoticeOf: el Aura que se promete', () => {
  it('sin monto, aura es null y el cuerpo termina en «Compartila.» (T-226-25)', () => {
    const notice = achievementNoticeOf(2000100, dataDe({ auraPerShare: null }))
    expect(notice?.aura).toBeNull()
    expect(notice?.body.endsWith('Compartila.')).toBe(true)
    expect(notice?.body).not.toMatch(/Aura/)
  })

  it('un monto en cero tampoco se promete', () => {
    const notice = achievementNoticeOf(2000100, dataDe({ auraPerShare: 0 }))
    expect(notice?.aura).toBeNull()
    expect(notice?.body.endsWith('Compartila.')).toBe(true)
  })
})

describe('achievementNoticeOf: una hazaña por llamada', () => {
  it('dos refs distintos dan dos avisos independientes (la 227 los junta)', () => {
    const data = dataDe()
    const a = achievementNoticeOf(2000100, data)
    const b = achievementNoticeOf(WEEK_PODIUM.ref, data)
    expect(a?.ref).toBe(2000100)
    expect(b?.ref).toBe(WEEK_PODIUM.ref)
    expect(a?.medalKey).not.toBe(b?.medalKey)
  })
})

function dataDe(over?: Partial<AchievementsData>): AchievementsData {
  return dataOf(medalsTodo(), over)
}
