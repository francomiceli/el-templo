import { describe, it, expect } from 'vitest'
import {
  DEMO_BACKGROUND_IDS,
  DEMO_PIECE_IDS,
  demoInvitationPiece,
  demoPending,
  demoPeriodPiece,
  demoQueryString,
  parseDemoQuery,
} from '../demo-piece'
import type { DemoPieceQuery } from '../demo-piece'
import { DEMO_CODES, demoShareContext, isDemoCodeMode } from '../demo-shared'
import * as yearDemo from '../demo-year'
import { pieceCardOf } from '../piece-copy'
import type { PeriodCard, PlainCard } from '../piece-copy'
import { buildPieceSpec } from '../piece-spec'
import type { AchievementCard } from '../piece-copy'

// Fase 225.1, plan 09: los datos de mentira de las piezas de semana, mes e invitación y la lectura
// de la URL de la pantalla de prueba. Todo es DE MENTIRA: ningún alumno real.

const DEFAULTS: DemoPieceQuery = {
  vista: 'indice',
  pieza: 'semana',
  ejercicios: 4,
  cifras: false,
  sesiones: null,
  dias: [],
  familias: null,
  codigo: 'normal',
  fondo: 'anillas',
}

function periodOf(piece: ReturnType<typeof demoPending>, code: 'normal' | 'sin' = 'normal') {
  const spec = buildPieceSpec(piece, demoShareContext(code, 0, []), code !== 'sin')
  return pieceCardOf(spec)
}

function asPeriod(card: ReturnType<typeof pieceCardOf>): PeriodCard {
  if (card.kind !== 'period') throw new Error('se esperaba una tarjeta de período')
  return card
}

function asPlain(card: ReturnType<typeof pieceCardOf>): PlainCard {
  if (card.kind !== 'plain') throw new Error('se esperaba una tarjeta simple')
  return card
}

describe('lo común a las dos pantallas de prueba', () => {
  it('el demo del año reexporta las MISMAS referencias que el archivo neutro', () => {
    expect(yearDemo.DEMO_CODES).toBe(DEMO_CODES)
    expect(yearDemo.demoShareContext).toBe(demoShareContext)
    expect(yearDemo.isDemoCodeMode).toBe(isDemoCodeMode)
  })

  it('el contexto con código trae el código normal, la cuenta y la URL de mentira', () => {
    const context = demoShareContext('normal', 0, [])
    expect(context.eligible).toBe(true)
    expect(context.code).toBe(DEMO_CODES.normal)
    expect(context.shareUrl).toContain('.invalid')
    expect(context.auraOffer).toBeNull()
  })

  it('sin código no hay código ni URL', () => {
    const context = demoShareContext('sin', 0, [])
    expect(context.code).toBeNull()
    expect(context.shareUrl).toBeNull()
  })
})

describe('parseDemoQuery: valores por defecto', () => {
  it('sin nada devuelve el índice con la semana de cuatro ejercicios', () => {
    expect(parseDemoQuery({})).toEqual(DEFAULTS)
  })

  it('respeta los valores válidos', () => {
    expect(
      parseDemoQuery({
        vista: 'pieza',
        pieza: 'mes',
        ejercicios: '2',
        cifras: '1',
        sesiones: '1',
        codigo: 'sin',
        fondo: 'foto-clara',
      }),
    ).toEqual({
      vista: 'pieza',
      pieza: 'mes',
      ejercicios: 2,
      cifras: true,
      sesiones: 1,
      dias: [],
      familias: null,
      codigo: 'sin',
      fondo: 'foto-clara',
    })
  })

  it('acepta todas las vistas, piezas y fondos conocidos', () => {
    for (const vista of ['indice', 'pieza', 'app'] as const) {
      expect(parseDemoQuery({ vista }).vista).toBe(vista)
    }
    for (const pieza of DEMO_PIECE_IDS) expect(parseDemoQuery({ pieza }).pieza).toBe(pieza)
    for (const fondo of DEMO_BACKGROUND_IDS) expect(parseDemoQuery({ fondo }).fondo).toBe(fondo)
  })

  it('los siete fondos son los tres relieves y las cuatro fotos', () => {
    expect([...DEMO_BACKGROUND_IDS]).toEqual([
      'anillas',
      'barra',
      'templo',
      'foto-clara',
      'foto-oscura',
      'foto-color',
      'foto-bn',
    ])
  })

  it('las siete piezas son semana, mes, invitación y las cuatro hazañas', () => {
    expect([...DEMO_PIECE_IDS]).toEqual([
      'semana',
      'mes',
      'invitacion',
      'hazana-sesiones',
      'hazana-antiguedad',
      'hazana-especiales',
      'hazana-podio',
    ])
  })
})

describe('parseDemoQuery: el código', () => {
  it('«0» es sin código, «1» es normal y «largo» es largo', () => {
    expect(parseDemoQuery({ codigo: '0' }).codigo).toBe('sin')
    expect(parseDemoQuery({ codigo: '1' }).codigo).toBe('normal')
    expect(parseDemoQuery({ codigo: 'largo' }).codigo).toBe('largo')
    expect(parseDemoQuery({ codigo: 'normal' }).codigo).toBe('normal')
  })

  it('otro texto cae a normal', () => {
    expect(parseDemoQuery({ codigo: 'xyz' }).codigo).toBe('normal')
  })
})

describe('parseDemoQuery: las cifras', () => {
  it('«1» y «4» son cuatro cifras', () => {
    expect(parseDemoQuery({ cifras: '1' }).cifras).toBe(true)
    expect(parseDemoQuery({ cifras: '4' }).cifras).toBe(true)
  })

  it('cualquier otra cosa es no', () => {
    for (const cifras of ['0', '2', 'si', '', undefined, 1, null]) {
      expect(parseDemoQuery({ cifras }).cifras).toBe(false)
    }
  })
})

describe('parseDemoQuery: los valores inválidos caen al de por defecto, cada uno por separado', () => {
  it('vista', () => {
    expect(parseDemoQuery({ vista: 'x' }).vista).toBe('indice')
  })

  it('pieza', () => {
    expect(parseDemoQuery({ pieza: 'año' }).pieza).toBe('semana')
  })

  it('ejercicios fuera de 0 a 4 o que no son enteros', () => {
    for (const ejercicios of ['5', '-1', '1.5', 'abc', '', ' ', '2e0']) {
      expect(parseDemoQuery({ ejercicios }).ejercicios, ejercicios).toBe(4)
    }
  })

  it('ejercicios acepta de 0 a 4', () => {
    for (const n of [0, 1, 2, 3, 4] as const) {
      expect(parseDemoQuery({ ejercicios: String(n) }).ejercicios).toBe(n)
    }
  })

  it('sesiones solo acepta enteros de 0 a 999', () => {
    for (const sesiones of ['1000', '-2', '2.5', 'abc', '', ' ']) {
      expect(parseDemoQuery({ sesiones }).sesiones, sesiones).toBeNull()
    }
    expect(parseDemoQuery({ sesiones: '0' }).sesiones).toBe(0)
    expect(parseDemoQuery({ sesiones: '999' }).sesiones).toBe(999)
  })

  it('fondo', () => {
    expect(parseDemoQuery({ fondo: 'sunion' }).fondo).toBe('anillas')
  })

  it('un valor que no es texto se ignora', () => {
    const query = parseDemoQuery({
      vista: 3,
      pieza: {},
      ejercicios: 2,
      cifras: true,
      sesiones: 5,
      codigo: null,
      fondo: 1,
    })
    expect(query).toEqual(DEFAULTS)
  })

  it('un parámetro suelto no cambia a los demás', () => {
    expect(parseDemoQuery({ ejercicios: '9', fondo: 'barra' })).toEqual({
      ...DEFAULTS,
      fondo: 'barra',
    })
  })
})

describe('parseDemoQuery: parámetros repetidos', () => {
  it('un arreglo toma el primero', () => {
    expect(parseDemoQuery({ pieza: ['mes', 'semana'], fondo: ['templo', 'barra'] })).toEqual({
      ...DEFAULTS,
      pieza: 'mes',
      fondo: 'templo',
    })
  })

  it('si el primero es inválido no salta al segundo', () => {
    expect(parseDemoQuery({ pieza: ['x', 'mes'] }).pieza).toBe('semana')
  })

  it('un arreglo vacío o con un null cae al valor por defecto', () => {
    expect(parseDemoQuery({ pieza: [], sesiones: [null, '3'] })).toEqual(DEFAULTS)
  })
})

describe('demoPeriodPiece: la semana', () => {
  const piece = demoPeriodPiece('week', { ejercicios: 4, cifras: false, sesiones: null })

  it('lleva la clave de la semana y no es compacta', () => {
    expect(piece.key).toEqual({ kind: 'week', ref: 20261207 })
    expect(piece.compact).toBe(false)
  })

  it('el dato grande son 4 sesiones', () => {
    expect(piece.content.hero).toEqual({ value: '4', unit: 'sesiones' })
  })

  it('trae las cuatro líneas de los ejemplos de D-15', () => {
    expect(piece.content.exercises).toEqual([
      { family: 'pullUps', unit: 'reps', atLeast: 15 },
      { family: 'vertical', unit: 'minutes', atLeast: 1 },
      { family: 'plank', unit: 'minutes', atLeast: 1 },
      { family: 'squats', unit: 'reps', atLeast: 75 },
    ])
  })

  it('trae un texto de acompañamiento de mentira', () => {
    expect(piece.content.messageLead).toBe('Mirá mi semana en El Templo.')
  })
})

describe('demoPeriodPiece: el mes', () => {
  const piece = demoPeriodPiece('month', { ejercicios: 4, cifras: false, sesiones: null })

  it('lleva la clave del mes', () => {
    expect(piece.key).toEqual({ kind: 'month', ref: 202612 })
    expect(piece.compact).toBe(false)
  })

  it('el dato grande son 14 sesiones', () => {
    expect(piece.content.hero.value).toBe('14')
  })

  it('trae las líneas del mes típico de D-15', () => {
    expect(piece.content.exercises).toEqual([
      { family: 'pullUps', unit: 'reps', atLeast: 75 },
      { family: 'vertical', unit: 'minutes', atLeast: 2 },
      { family: 'plank', unit: 'minutes', atLeast: 3 },
      { family: 'squats', unit: 'reps', atLeast: 300 },
    ])
    expect(piece.content.messageLead).toBe('Mirá mi mes en El Templo.')
  })
})

describe('demoPeriodPiece: cuántos ejercicios entran', () => {
  function families(n: 0 | 1 | 2 | 3 | 4) {
    return demoPeriodPiece('week', {
      ejercicios: n,
      cifras: false,
      sesiones: null,
    }).content.exercises.map((line) => line.family)
  }

  it('4 son las cuatro', () => {
    expect(families(4)).toEqual(['pullUps', 'vertical', 'plank', 'squats'])
  })

  it('3 es la semana típica, sin vertical', () => {
    expect(families(3)).toEqual(['pullUps', 'plank', 'squats'])
  })

  it('2 son dominadas y sentadillas', () => {
    expect(families(2)).toEqual(['pullUps', 'squats'])
  })

  it('1 es solo plancha (la fila con una sola celda)', () => {
    expect(families(1)).toEqual(['plank'])
  })

  it('0 no trae ninguna', () => {
    expect(families(0)).toEqual([])
  })
})

describe('demoPeriodPiece: cifras y sesiones', () => {
  it('con cifras los números son los de cuatro cifras, respetando cuáles entran', () => {
    const all = demoPeriodPiece('month', { ejercicios: 4, cifras: true, sesiones: null })
    expect(all.content.exercises.map((line) => line.atLeast)).toEqual([1000, 120, 120, 1000])
    const three = demoPeriodPiece('week', { ejercicios: 3, cifras: true, sesiones: null })
    expect(three.content.exercises.map((line) => line.atLeast)).toEqual([1000, 120, 1000])
  })

  it('las cifras y las unidades de cada línea son coherentes', () => {
    const piece = demoPeriodPiece('week', { ejercicios: 4, cifras: true, sesiones: null })
    for (const line of piece.content.exercises) {
      expect(line.unit).toBe(
        line.family === 'vertical' || line.family === 'plank' ? 'minutes' : 'reps',
      )
    }
  })

  it('sesiones pisa el dato grande, también el 1 y el 0', () => {
    expect(
      demoPeriodPiece('week', { ejercicios: 0, cifras: false, sesiones: 1 }).content.hero.value,
    ).toBe('1')
    expect(
      demoPeriodPiece('month', { ejercicios: 0, cifras: false, sesiones: 0 }).content.hero.value,
    ).toBe('0')
    expect(
      demoPeriodPiece('month', { ejercicios: 0, cifras: false, sesiones: 27 }).content.hero.value,
    ).toBe('27')
  })

  it('cada llamada devuelve objetos nuevos', () => {
    const first = demoPeriodPiece('week', { ejercicios: 4, cifras: false, sesiones: null })
    first.content.exercises[0].atLeast = 9999
    first.content.hero.value = 'x'
    first.key.ref = 1
    const second = demoPeriodPiece('week', { ejercicios: 4, cifras: false, sesiones: null })
    expect(second.content.exercises[0].atLeast).toBe(15)
    expect(second.content.hero.value).toBe('4')
    expect(second.key.ref).toBe(20261207)
  })
})

describe('de punta a punta por el camino real (buildPieceSpec y pieceCardOf)', () => {
  it('la semana típica: «MI SEMANA», «SESIONES» y tres celdas con «+ DE»', () => {
    const card = asPeriod(periodOf(demoPending({ ...DEFAULTS, ejercicios: 3 })))
    expect(card.title).toBe('MI SEMANA')
    expect(card.hero).toEqual({ value: '4', unit: 'SESIONES' })
    expect(card.cells.map((cell) => [cell.prefix, cell.value, cell.small, cell.label])).toEqual([
      ['+ DE', '15', '', 'DOMINADAS'],
      ['+ DE', '1', 'MIN', 'PLANCHA'],
      ['+ DE', '75', '', 'SQUATS'],
    ])
  })

  it('el mes de cuatro ejercicios: «MI MES» y cuatro celdas', () => {
    const card = asPeriod(periodOf(demoPending({ ...DEFAULTS, pieza: 'mes' })))
    expect(card.title).toBe('MI MES')
    expect(card.hero.value).toBe('14')
    expect(card.cells.map((cell) => [cell.prefix, cell.value, cell.small, cell.label])).toEqual([
      ['+ DE', '75', '', 'DOMINADAS'],
      ['+ DE', '2', 'MIN', 'VERTICAL'],
      ['+ DE', '3', 'MIN', 'PLANCHA'],
      ['+ DE', '300', '', 'SQUATS'],
    ])
  })

  it('con un solo ejercicio hay una sola celda: la plancha', () => {
    const card = asPeriod(periodOf(demoPending({ ...DEFAULTS, ejercicios: 1 })))
    expect(card.cells).toHaveLength(1)
    expect(card.cells[0]).toMatchObject({
      prefix: '+ DE',
      value: '1',
      small: 'MIN',
      label: 'PLANCHA',
    })
  })

  it('con una sesión y sin ejercicios es «1 SESIÓN» sin celdas', () => {
    const card = asPeriod(periodOf(demoPending({ ...DEFAULTS, ejercicios: 0, sesiones: 1 })))
    expect(card.hero).toEqual({ value: '1', unit: 'SESIÓN' })
    expect(card.cells).toEqual([])
  })

  it('con cuatro cifras las celdas llevan 1000 y 120', () => {
    const card = asPeriod(periodOf(demoPending({ ...DEFAULTS, cifras: true })))
    expect(card.cells.map((cell) => cell.value)).toEqual(['1000', '120', '120', '1000'])
  })
})

describe('la invitación de mentira', () => {
  it('con código es la tarjeta simple con el 3 y compacta', () => {
    const piece = demoInvitationPiece()
    const spec = buildPieceSpec(piece, demoShareContext('normal', 0, []), true)
    const card = asPlain(pieceCardOf(spec))
    expect(card.kicker).toBe('TE INVITO A EL TEMPLO')
    expect(card.hero.value).toBe('3')
    expect(card.hero.unitLines).toEqual(['SESIONES GRATIS', 'DE PRUEBA'])
    expect(spec.invite.compact).toBe(true)
    expect(spec.invite.code).toBe(DEMO_CODES.normal)
  })

  it('sin código es el 1 y en singular', () => {
    const spec = buildPieceSpec(demoInvitationPiece(), demoShareContext('sin', 0, []), false)
    const card = asPlain(pieceCardOf(spec))
    expect(card.hero.value).toBe('1')
    expect(card.hero.unitLines).toEqual(['SESIÓN GRATIS', 'DE PRUEBA'])
    expect(spec.invite.code).toBeNull()
  })

  it('con código largo la franja lleva el código largo', () => {
    const spec = buildPieceSpec(demoInvitationPiece(), demoShareContext('largo', 0, []), true)
    expect(spec.invite.code).toBe(DEMO_CODES.largo)
  })

  it('cada llamada devuelve una pieza nueva', () => {
    expect(demoInvitationPiece()).not.toBe(demoInvitationPiece())
    expect(demoInvitationPiece().key).not.toBe(demoInvitationPiece().key)
  })
})

describe('demoPending elige la pieza', () => {
  it('semana, mes e invitación', () => {
    expect(demoPending({ ...DEFAULTS, pieza: 'semana' }).key.kind).toBe('week')
    expect(demoPending({ ...DEFAULTS, pieza: 'mes' }).key.kind).toBe('month')
    expect(demoPending({ ...DEFAULTS, pieza: 'invitacion' }).key.kind).toBe('invite')
  })

  it('pasa los ejercicios, las cifras y las sesiones a la pieza de período', () => {
    const piece = demoPending({
      ...DEFAULTS,
      pieza: 'mes',
      ejercicios: 2,
      cifras: true,
      sesiones: 7,
    })
    expect(piece.content.hero.value).toBe('7')
    expect(piece.content.exercises.map((line) => line.atLeast)).toEqual([1000, 1000])
  })

  it('la invitación ignora los ejercicios y las sesiones', () => {
    const piece = demoPending({ ...DEFAULTS, pieza: 'invitacion', ejercicios: 0, sesiones: 9 })
    expect(piece.content.hero.value).toBe('3')
    expect(piece.content.exercises).toEqual([])
  })
})

describe('demoQueryString', () => {
  function roundTrip(query: Partial<DemoPieceQuery>): DemoPieceQuery {
    const params = new URLSearchParams(demoQueryString(query))
    const record: Record<string, string> = {}
    params.forEach((value, key) => {
      record[key] = value
    })
    return parseDemoQuery(record)
  }

  it('una variante se lee de vuelta igual', () => {
    expect(roundTrip({ vista: 'pieza', pieza: 'mes', ejercicios: 0 })).toEqual({
      ...DEFAULTS,
      vista: 'pieza',
      pieza: 'mes',
      ejercicios: 0,
    })
  })

  it('todos los campos juntos se leen de vuelta', () => {
    const full: DemoPieceQuery = {
      vista: 'app',
      pieza: 'invitacion',
      ejercicios: 1,
      cifras: true,
      sesiones: 1,
      dias: [1, 2, 4, 5],
      familias: ['vertical', 'rows'],
      codigo: 'largo',
      fondo: 'foto-bn',
    }
    expect(roundTrip(full)).toEqual(full)
  })

  it('el código «sin» y las sesiones en cero sobreviven', () => {
    expect(roundTrip({ codigo: 'sin', sesiones: 0 })).toEqual({
      ...DEFAULTS,
      codigo: 'sin',
      sesiones: 0,
    })
  })

  it('lo que no se pasa no aparece en la URL', () => {
    expect(demoQueryString({})).toBe('')
    expect(demoQueryString({ pieza: 'mes' })).toBe('pieza=mes')
  })
})

describe('demoPending: las piezas de hazaña (fase 226)', () => {
  function achievementOf(pieza: DemoPieceQuery['pieza']): AchievementCard {
    const card = periodOf(demoPending({ ...DEFAULTS, pieza }))
    if (card.kind !== 'achievement') throw new Error('se esperaba una tarjeta de hazaña')
    return card
  }

  it('sesiones: pieza de hazaña con el escalón de 100 de Sofía', () => {
    const piece = demoPending({ ...DEFAULTS, pieza: 'hazana-sesiones' })
    expect(piece.key.kind).toBe('achievement')
    expect(piece.key.ref).toBe(2000100)
    expect(achievementOf('hazana-sesiones').medalKey).toBe('sessions')
  })

  it('antigüedad: el escalón de 24 meses (2 años)', () => {
    const piece = demoPending({ ...DEFAULTS, pieza: 'hazana-antiguedad' })
    expect(piece.key.kind).toBe('achievement')
    expect(piece.key.ref).toBe(1000024)
    expect(achievementOf('hazana-antiguedad').medalKey).toBe('tenure')
  })

  it('especiales: el escalón de 1 actividad', () => {
    const piece = demoPending({ ...DEFAULTS, pieza: 'hazana-especiales' })
    expect(piece.key.ref).toBe(3000001)
    expect(achievementOf('hazana-especiales').medalKey).toBe('specials')
  })

  it('podio: el más nuevo de Sofía, de la familia 4 (semana)', () => {
    const piece = demoPending({ ...DEFAULTS, pieza: 'hazana-podio' })
    expect(piece.key.kind).toBe('achievement')
    expect(Math.floor(piece.key.ref / 1_000_000)).toBe(4)
    const card = achievementOf('hazana-podio')
    expect(card.medalKey).toBe('podium')
    expect(card.hero.sup).toBe('º')
    expect(card.foot.period).not.toBeNull()
  })

  it('las cuatro salen del camino real sin código y con código', () => {
    for (const pieza of [
      'hazana-sesiones',
      'hazana-antiguedad',
      'hazana-especiales',
      'hazana-podio',
    ] as const) {
      for (const code of ['normal', 'sin'] as const) {
        const card = periodOf(demoPending({ ...DEFAULTS, pieza }), code)
        expect(card.kind, `${pieza} ${code}`).toBe('achievement')
      }
    }
  })

  it('ignora los ejercicios, las cifras y las sesiones de la URL', () => {
    const base = demoPending({ ...DEFAULTS, pieza: 'hazana-sesiones' })
    const other = demoPending({
      ...DEFAULTS,
      pieza: 'hazana-sesiones',
      ejercicios: 0,
      cifras: true,
      sesiones: 9,
    })
    expect(other.content).toEqual(base.content)
    expect(other.content.exercises).toEqual([])
  })

  it('parseDemoQuery acepta los cuatro ids nuevos', () => {
    for (const pieza of [
      'hazana-sesiones',
      'hazana-antiguedad',
      'hazana-especiales',
      'hazana-podio',
    ] as const) {
      expect(parseDemoQuery({ pieza }).pieza).toBe(pieza)
    }
  })
})

describe('demo: días con sesión y familias de relleno', () => {
  it('`dias` se lee ordenado, sin repetidos y sin lo que no es un día', () => {
    expect(parseDemoQuery({ dias: '5,1,1,x,0,32,2' }).dias).toEqual([1, 2, 5])
    expect(parseDemoQuery({}).dias).toEqual([])
  })

  it('`familias` deja solo las que existen, y sin ninguna cae a null', () => {
    expect(parseDemoQuery({ familias: 'rows,otra,frontLever' }).familias).toEqual([
      'rows',
      'frontLever',
    ])
    expect(parseDemoQuery({ familias: 'otra' }).familias).toBeNull()
  })

  it('la semana arma `days` con las fechas del lunes del ref', () => {
    const piece = demoPeriodPiece('week', {
      ejercicios: 0,
      cifras: false,
      sesiones: null,
      dias: [1, 7],
    })
    expect(piece.content.days).toEqual(['2026-12-07', '2026-12-13'])
  })

  it('sin `dias` la pieza no trae `days`, y `familias` manda sobre `ejercicios`', () => {
    const piece = demoPeriodPiece('week', {
      ejercicios: 4,
      cifras: false,
      sesiones: null,
      familias: ['lunges', 'frontLever'],
    })
    expect('days' in piece.content).toBe(false)
    expect(piece.content.exercises.map((line) => [line.family, line.unit])).toEqual([
      ['lunges', 'reps'],
      ['frontLever', 'minutes'],
    ])
  })
})
