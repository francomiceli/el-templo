import { describe, it, expect } from 'vitest'
import { demoBatchPieces, demoPeriodResponse, parseResumenDemoQuery } from '../demo-resumen'
import { achievementFamilyOf } from '../achievement-types'
import { initialPeriodTab, periodTabs } from '../../agora/utils/agora-period-card'

// Fase 227, plan 19 (D-19): los datos de mentira de la pantalla de prueba de la tanda y la tarjeta.

describe('lectura de la URL', () => {
  it('sin nada pide la tanda de 3 avisos en el primero, sin pista, ni compartidos', () => {
    expect(parseResumenDemoQuery({})).toEqual({
      vista: 'tanda',
      avisos: 3,
      en: 0,
      compartido: [],
      pista: false,
      caso: 'ambas',
      relieve: 'anillas',
      pestana: null,
      ancho: 390,
    })
  })

  it('lee cada parámetro válido', () => {
    expect(
      parseResumenDemoQuery({
        vista: 'tarjeta',
        avisos: '5',
        en: '2',
        compartido: '0,3',
        pista: '1',
        caso: 'compartida',
        relieve: 'atleta',
        pestana: 'week',
        ancho: '320',
      }),
    ).toEqual({
      vista: 'tarjeta',
      avisos: 5,
      en: 2,
      compartido: [0, 3],
      pista: true,
      caso: 'compartida',
      relieve: 'atleta',
      pestana: 'week',
      ancho: 320,
    })
  })

  it('valores raros caen al de por defecto, cada uno por su cuenta', () => {
    const query = parseResumenDemoQuery({
      vista: ['otra'],
      avisos: '4',
      en: '-1',
      compartido: 'x',
      pista: 'si',
      caso: 7,
      relieve: 'azul',
      pestana: 'year',
      ancho: '500',
    })
    expect(query.vista).toBe('tanda')
    expect(query.avisos).toBe(3)
    expect(query.en).toBe(0)
    expect(query.compartido).toEqual([])
    expect(query.pista).toBe(false)
    expect(query.caso).toBe('ambas')
    expect(query.relieve).toBe('anillas')
    expect(query.pestana).toBeNull()
    expect(query.ancho).toBe(390)
  })

  it('`ancho` solo acepta 320, 360, 390 y 430; lo demás cae a 390', () => {
    for (const ancho of [320, 360, 390, 430]) {
      expect(parseResumenDemoQuery({ ancho: String(ancho) }).ancho).toBe(ancho)
    }
    for (const raro of ['0', '321', '-360', 'ancho', '', '390px']) {
      expect(parseResumenDemoQuery({ ancho: raro }).ancho, raro).toBe(390)
    }
    expect(parseResumenDemoQuery({ ancho: ['360', '430'] }).ancho).toBe(360)
  })

  it('un parámetro repetido toma el primero', () => {
    expect(parseResumenDemoQuery({ vista: ['tarjeta', 'tanda'] }).vista).toBe('tarjeta')
  })

  it('`en` fuera de rango cae a 0 según la cantidad de avisos', () => {
    expect(parseResumenDemoQuery({ avisos: '1', en: '1' }).en).toBe(0)
    expect(parseResumenDemoQuery({ avisos: '3', en: '3' }).en).toBe(0)
    expect(parseResumenDemoQuery({ avisos: '3', en: '2' }).en).toBe(2)
    expect(parseResumenDemoQuery({ avisos: '5', en: '4' }).en).toBe(4)
  })

  it('`compartido` ignora índices inválidos y repetidos, y sale ordenado', () => {
    expect(parseResumenDemoQuery({ avisos: '3', compartido: '2,0,0,7,x,1.5,' }).compartido).toEqual(
      [0, 2],
    )
  })
})

describe('los avisos de la tanda', () => {
  const orderOf = (avisos: 1 | 3 | 5): string[] =>
    demoBatchPieces(avisos).map((entry) =>
      entry.type === 'period' ? entry.kind : `achievement:${achievementFamilyOf(entry.key.ref)}`,
    )

  it('con 1 aviso es solo la semana', () => {
    expect(orderOf(1)).toEqual(['week'])
  })

  it('con 3: el podio de la semana, el mes y la semana', () => {
    const entries = demoBatchPieces(3)
    expect(entries.map((entry) => entry.type)).toEqual(['achievement', 'period', 'period'])
    expect(orderOf(3).slice(1)).toEqual(['month', 'week'])
  })

  it('con 5: podio, 100 sesiones, antigüedad, mes y semana, sin repetir claves', () => {
    const entries = demoBatchPieces(5)
    expect(entries).toHaveLength(5)
    expect(entries.map((entry) => entry.type)).toEqual([
      'achievement',
      'achievement',
      'achievement',
      'period',
      'period',
    ])
    expect(orderOf(5).slice(3)).toEqual(['month', 'week'])
    const keys = entries.map((entry) => `${entry.key.kind}:${entry.key.ref}`)
    expect(new Set(keys).size).toBe(5)
  })

  it('cada aviso de hazaña trae su aviso armado y la tanda nunca trae el resumen del año', () => {
    for (const avisos of [1, 3, 5] as const) {
      for (const entry of demoBatchPieces(avisos)) {
        expect(entry.key.kind).not.toBe('year')
        if (entry.type === 'achievement') expect(entry.notice).toBeTruthy()
      }
    }
  })

  it('la semana es del 7 al 13 de diciembre con 4 sesiones y 4 ejercicios', () => {
    const week = demoBatchPieces(1)[0]
    if (week?.type !== 'period') throw new Error('se esperaba un período')
    expect(week.item).toMatchObject({ start: '2026-12-07', end: '2026-12-13', sessions: 4 })
    expect(week.item.exercises).toHaveLength(4)
    expect(week.item.shared).toBe(false)
  })
})

describe('la respuesta de la tarjeta', () => {
  it('ambas: semana de 4 sesiones con 4 ejercicios y noviembre con 14 sesiones', () => {
    const data = demoPeriodResponse('ambas')
    if (!data.eligible) throw new Error('se esperaba elegible')
    expect(data.auraPerShare).toBe(2)
    expect(data.week).toMatchObject({
      start: '2026-12-07',
      end: '2026-12-13',
      sessions: 4,
      shared: false,
    })
    expect(data.week?.exercises).toHaveLength(4)
    expect(data.month).toMatchObject({ start: '2026-11-01', end: '2026-11-30', sessions: 14 })
    expect(periodTabs(data)).toEqual(['week', 'month'])
    expect(initialPeriodTab(data)).toBe('week')
  })

  it('mes: solo noviembre y sin ejercicios', () => {
    const data = demoPeriodResponse('mes')
    if (!data.eligible) throw new Error('se esperaba elegible')
    expect(data.week).toBeNull()
    expect(data.month?.exercises).toEqual([])
    expect(periodTabs(data)).toEqual(['month'])
  })

  it('compartida: la semana ya compartida y el mes no', () => {
    const data = demoPeriodResponse('compartida')
    if (!data.eligible) throw new Error('se esperaba elegible')
    expect(data.week?.shared).toBe(true)
    expect(data.month?.shared).toBe(false)
  })

  it('nada: sin semana ni mes, así que la sección no se dibuja', () => {
    const data = demoPeriodResponse('nada')
    if (!data.eligible) throw new Error('se esperaba elegible')
    expect(data.week).toBeNull()
    expect(data.month).toBeNull()
    expect(periodTabs(data)).toEqual([])
    expect(initialPeriodTab(data)).toBeNull()
  })
})
