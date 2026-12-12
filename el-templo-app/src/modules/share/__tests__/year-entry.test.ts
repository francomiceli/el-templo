import { describe, it, expect } from 'vitest'
import {
  YEAR_ENTRY_HEIGHT_PX,
  YEAR_ENTRY_RADIUS_PX,
  buildYearEntryModel,
  yearEntryFanAngles,
} from '../year-entry'
import type { YearCard, YearSummaryResponse } from '../year-types'

// Entrada «Tu 2026» de Mi Templo (sketch 060, la elegida): el modelo que pinta `Mi2026Entry.vue`.

const SIX: YearCard[] = [
  { n: 1, ref: 20261, sessions: 125, weeks: 45, recordWeek: 5 },
  { n: 2, ref: 20262, hour: '18:00', band: null, atHeroCount: 80, weekday: 2, earlyLate: null },
  { n: 3, ref: 20263, branch: { percent: 3, name: 'Mario Bravo' }, all: 5 },
  {
    n: 4,
    ref: 20264,
    lines: [
      { family: 'squats', unit: 'reps', atLeast: 400 },
      { family: 'plank', unit: 'minutes', atLeast: 30 },
    ],
  },
  { n: 5, ref: 20265, aura: 319, activities: 6, checkIns: 40, auraGiven: 10, auraReceived: 12 },
  { n: 6, ref: 20266, sessions: 125, weeks: 45, hour: '18:00', aura: 319 },
]

function presentation(cards: YearCard[]): YearSummaryResponse {
  return {
    eligible: true,
    year: 2026,
    sessions: 125,
    reachedFloor: true,
    entry: 'presentation',
    tenure: null,
    cards,
  }
}

function welcome(sessions: number): YearSummaryResponse {
  return {
    eligible: true,
    year: 2026,
    sessions,
    reachedFloor: false,
    entry: 'welcome',
    tenure: { months: 1, weeks: 5 },
    cards: [],
  }
}

function withShared(refs: number[]): YearCard[] {
  return SIX.map((card) => ({ ...card, shared: refs.includes(card.ref) }))
}

describe('yearEntryFanAngles', () => {
  it('con seis da el abanico del sketch', () => {
    expect(yearEntryFanAngles(6)).toEqual([-45, -29, -13, 3, 19, 35])
  })

  it('con menos tarjetas conserva el paso de 16° y el mismo centro', () => {
    expect(yearEntryFanAngles(2)).toEqual([-13, 3])
    expect(yearEntryFanAngles(3)).toEqual([-21, -5, 11])
    expect(yearEntryFanAngles(5)).toEqual([-37, -21, -5, 11, 27])
  })

  it('una sola tarjeta va apenas volcada a la derecha', () => {
    expect(yearEntryFanAngles(1)).toEqual([8])
  })

  it('cero, negativos y no enteros no dibujan nada', () => {
    expect(yearEntryFanAngles(0)).toEqual([])
    expect(yearEntryFanAngles(-2)).toEqual([])
    expect(yearEntryFanAngles(2.5)).toEqual([])
  })
})

describe('buildYearEntryModel: presentación', () => {
  it('seis mini tarjetas con el dato corto de cada tarjeta, en orden', () => {
    const model = buildYearEntryModel(presentation(SIX))
    expect(model?.kind).toBe('presentation')
    expect(model?.minis.map((m) => m.value)).toEqual(['125', '18h', '3%', '400', '319', '45'])
    expect(model?.minis.map((m) => m.ref)).toEqual([20261, 20262, 20263, 20264, 20265, 20266])
    expect(model?.minis.map((m) => m.angle)).toEqual([-45, -29, -13, 3, 19, 35])
  })

  it('sin compartir nada: ninguna dorada y la ficha dice lo que se puede sumar', () => {
    const model = buildYearEntryModel(presentation(SIX))
    if (model?.kind !== 'presentation') throw new Error('se esperaba la presentación')
    expect(model.minis.every((m) => !m.shared)).toBe(true)
    expect(model.aura).toBe('✦ +12')
  })

  it('con dos compartidas: esas van doradas y la ficha dice «✦ 4 de 12»', () => {
    const model = buildYearEntryModel(presentation(withShared([20261, 20264])))
    if (model?.kind !== 'presentation') throw new Error('se esperaba la presentación')
    expect(model.minis.map((m) => m.shared)).toEqual([true, false, false, true, false, false])
    expect(model.aura).toBe('✦ 4 de 12')
  })

  it('con todas compartidas: «✦ 12 de 12»', () => {
    const model = buildYearEntryModel(presentation(withShared(SIX.map((c) => c.ref))))
    if (model?.kind !== 'presentation') throw new Error('se esperaba la presentación')
    expect(model.aura).toBe('✦ 12 de 12')
  })

  it('una API anterior no manda `shared`: ninguna dorada', () => {
    const model = buildYearEntryModel(presentation(SIX))
    expect(model?.minis.some((m) => m.shared)).toBe(false)
  })

  it('la ficha nunca cuenta tarjetas («6 tarjetas», «2 de 6»)', () => {
    for (const refs of [[], [20261, 20262]]) {
      const model = buildYearEntryModel(presentation(withShared(refs)))
      if (model?.kind !== 'presentation') throw new Error('se esperaba la presentación')
      expect(model.aura.toLowerCase()).not.toContain('tarjeta')
      expect(model.aura).not.toContain('de 6')
    }
  })

  it('solo cuenta las tarjetas que el resumen puede dibujar (y la ficha sigue a esa cuenta)', () => {
    const cards: YearCard[] = [
      SIX[0] as YearCard,
      // Sin hora ni franja: «Mi momento» no se dibuja.
      { n: 2, ref: 20262, hour: null, band: null, atHeroCount: 0, weekday: null, earlyLate: null },
      // Sin Aura: «Más que entrenar» no se dibuja.
      { n: 5, ref: 20265, aura: 0, activities: null, checkIns: null, auraGiven: null, auraReceived: null },
      SIX[5] as YearCard,
    ]
    const model = buildYearEntryModel(presentation(cards))
    if (model?.kind !== 'presentation') throw new Error('se esperaba la presentación')
    expect(model.minis.map((m) => m.ref)).toEqual([20261, 20266])
    expect(model.minis.map((m) => m.angle)).toEqual([-13, 3])
    expect(model.aura).toBe('✦ +4')
  })

  it('hora con minutos y franja: datos cortos que entran en la mini tarjeta', () => {
    const half: YearCard = {
      n: 2,
      ref: 20262,
      hour: '07:30',
      band: null,
      atHeroCount: 20,
      weekday: 1,
      earlyLate: null,
    }
    const band: YearCard = { ...half, hour: null, band: 'manana' }
    expect(buildYearEntryModel(presentation([half]))?.minis[0]).toMatchObject({
      value: '7:30',
      small: false,
    })
    // Seis letras: va en la letra chica.
    expect(buildYearEntryModel(presentation([band]))?.minis[0]).toMatchObject({
      value: 'mañana',
      small: true,
    })
  })

  it('un número de cinco cifras o más va en la letra chica; hasta cuatro, en la grande', () => {
    const aura = (n: number): YearCard => ({
      n: 5,
      ref: 20265,
      aura: n,
      activities: null,
      checkIns: null,
      auraGiven: null,
      auraReceived: null,
    })
    expect(buildYearEntryModel(presentation([aura(1240)]))?.minis[0]?.small).toBe(false)
    expect(buildYearEntryModel(presentation([aura(12400)]))?.minis[0]?.small).toBe(true)
  })

  it('de los ejercicios muestra el número más grande, venga en el orden que venga', () => {
    const exercises: YearCard = {
      n: 4,
      ref: 20264,
      lines: [
        { family: 'plank', unit: 'minutes', atLeast: 5 },
        { family: 'squats', unit: 'reps', atLeast: 400 },
        { family: 'pullUps', unit: 'reps', atLeast: 100 },
      ],
    }
    expect(buildYearEntryModel(presentation([exercises]))?.minis[0]?.value).toBe('400')
  })

  it('la general muestra las semanas (no repite las sesiones de la tarjeta 1); sin semanas, las sesiones', () => {
    const general = (weeks: number): YearCard => ({
      n: 6,
      ref: 20266,
      sessions: 125,
      weeks,
      hour: null,
      aura: null,
    })
    expect(buildYearEntryModel(presentation([general(45)]))?.minis[0]?.value).toBe('45')
    expect(buildYearEntryModel(presentation([general(0)]))?.minis[0]?.value).toBe('125')
  })

  it('sin ninguna tarjeta dibujable no hay entrada', () => {
    expect(buildYearEntryModel(presentation([]))).toBeNull()
  })
})

describe('buildYearEntryModel: bienvenida (sin piso)', () => {
  it('una sola mini tarjeta con sus sesiones y la frase que acompaña', () => {
    const model = buildYearEntryModel(welcome(7))
    if (model?.kind !== 'welcome') throw new Error('se esperaba la bienvenida')
    expect(model.minis).toEqual([
      { ref: 20260, value: '7', shared: false, small: false, angle: 8 },
    ])
    expect(model.notice).toBe('Tu resumen se arma sesión a sesión')
  })

  it('nunca nombra el mínimo de sesiones ni cuánto falta', () => {
    for (const sessions of [0, 1, 9]) {
      const model = buildYearEntryModel(welcome(sessions))
      if (model?.kind !== 'welcome') throw new Error('se esperaba la bienvenida')
      expect(model.notice).not.toMatch(/\d/)
      expect(model.notice).not.toMatch(/no llegás|falta|mínimo|llegues/i)
      // La bienvenida no lleva ficha de Aura.
      expect(Object.keys(model)).not.toContain('aura')
    }
  })

  it('con 0 sesiones la mini tarjeta va sin dato (nunca un 0)', () => {
    expect(buildYearEntryModel(welcome(0))?.minis[0]?.value).toBe('')
  })
})

describe('buildYearEntryModel: sin entrada', () => {
  it('quien no es elegible (menores, no alumnos, fuera de la prueba) no tiene entrada', () => {
    expect(buildYearEntryModel({ eligible: false })).toBeNull()
  })

  it('sin dato todavía no hay entrada', () => {
    expect(buildYearEntryModel(null)).toBeNull()
  })
})

describe('medidas de la entrada', () => {
  it('el alto y el radio son los del sketch (156 y 18): el esqueleto reserva lo mismo', () => {
    expect(YEAR_ENTRY_HEIGHT_PX).toBe(156)
    expect(YEAR_ENTRY_RADIUS_PX).toBe(18)
  })
})
