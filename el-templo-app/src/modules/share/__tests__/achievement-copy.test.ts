import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  ACHIEVEMENT_DESCRIPTIONS,
  ACHIEVEMENT_KIND_LABELS,
  ACHIEVEMENT_NAMES,
  MIS_HAZANAS_INTRO,
  MIS_HAZANAS_TITLE,
  SESSIONS_SINCE_NOTE,
  achievementPendingPiece,
  achievementPieceContent,
  coinFace,
  coinMetalValue,
  medalMissing,
  medalNote,
  medalProgress,
  medalStatus,
  noticeCopy,
  podiumFootText,
  podiumPeriodText,
  podiumPlace,
  podiumTitle,
  sharedNote,
  shareCaption,
  tenureFace,
  tenureText,
  visibleMedals,
} from '../achievement-copy'
import { MEDAL_ORDER } from '../achievement-types'
import type {
  AchievementCountMedal,
  AchievementPodiumItem,
  AchievementStepMedal,
  AchievementsData,
} from '../achievement-types'

// Fase 226, plan 10: las palabras de las hazañas. Se prueban con los tres alumnos del sketch 059
// («con todo», intermedio y nuevo) armados a mano, con los números que mandaría el servidor.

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
  isNew: false,
}

const MONTH_PODIUM: AchievementPodiumItem = {
  ref: 5002611,
  kind: 'month',
  start: '2026-11-01',
  end: '2026-11-30',
  place: 1,
  shared: true,
  isNew: false,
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

/** Sofía: 25 meses, 130 sesiones, 3 especiales, 4 podios. */
const TODO = dataOf({
  tenure: {
    ...stepMedal({ step: 24, nextStep: 36, missing: 11, shareRef: 1000024 }),
    months: 25,
  },
  sessions: countMedal(130, { step: 100, nextStep: 150, missing: 20, shareRef: 2000100 }),
  specials: countMedal(3, { step: 1, nextStep: 5, missing: 2, shareRef: 3000001 }),
  podium: { count: 4, recent: [WEEK_PODIUM, MONTH_PODIUM] },
})

/** Tomás: 6 meses, 62 sesiones, ninguna especial, 1 podio. */
const INTERMEDIO = dataOf({
  tenure: { ...stepMedal({ step: 6, nextStep: 12, missing: 6, shareRef: 1000006 }), months: 6 },
  sessions: countMedal(62, { step: 50, nextStep: 100, missing: 38, shareRef: 2000050 }),
  specials: countMedal(0, { nextStep: 1, missing: 1 }),
  podium: { count: 1, recent: [MONTH_PODIUM] },
})

/** Joaquín: 1 mes, 7 sesiones, nada. */
const NUEVO = dataOf({
  tenure: { ...stepMedal({ nextStep: 3, missing: 2 }), months: 1 },
  sessions: countMedal(7, { nextStep: 25, missing: 18 }),
  specials: countMedal(0, { nextStep: 1, missing: 1 }),
  podium: { count: 0, recent: [] },
})

describe('nombres, tipos y descripciones (D-24, D-02, D-03)', () => {
  it('los cuatro nombres son los de Franco', () => {
    expect(ACHIEVEMENT_NAMES).toEqual({
      tenure: 'La Histórica',
      sessions: 'La Tenaz',
      specials: 'La Aventurera',
      podium: 'La Olímpica',
    })
  })

  it('los tipos de arriba son los del sketch', () => {
    expect(ACHIEVEMENT_KIND_LABELS).toEqual({
      tenure: 'Antigüedad',
      sessions: 'Sesiones',
      specials: 'Actividades especiales',
      podium: 'Podio',
    })
  })

  it('las descripciones son las cuatro del sketch', () => {
    expect(ACHIEVEMENT_DESCRIPTIONS.tenure).toBe(
      'Tu tiempo en El Templo. Sube a los 3 meses, a los 6, al año y después cada año.',
    )
    expect(ACHIEVEMENT_DESCRIPTIONS.sessions).toBe(
      'Los días que entrenaste. Escalones: 25, 50, 100, 150 y 200.',
    )
    expect(ACHIEVEMENT_DESCRIPTIONS.specials).toBe(
      'Una por cada actividad especial de la grilla a la que fuiste.',
    )
    expect(ACHIEVEMENT_DESCRIPTIONS.podium).toBe(
      'Cada vez que quedás entre los 3 primeros de tu sede en el Olimpo, por Aura sumada de la semana o del mes.',
    )
  })

  it('las claves son exactamente las cuatro medallitas, sin Aura ni otras familias', () => {
    const expected = [...MEDAL_ORDER].sort()
    expect(Object.keys(ACHIEVEMENT_NAMES).sort()).toEqual(expected)
    expect(Object.keys(ACHIEVEMENT_KIND_LABELS).sort()).toEqual(expected)
    expect(Object.keys(ACHIEVEMENT_DESCRIPTIONS).sort()).toEqual(expected)
    expect(expected).toHaveLength(4)
  })

  it('el título, la introducción y la aclaración de sesiones', () => {
    expect(MIS_HAZANAS_TITLE).toBe('Mis hazañas')
    expect(MIS_HAZANAS_INTRO).toBe(
      'Las cuatro hazañas de El Templo. Las que todavía no tenés quedan en gris: tocá cualquiera para ver qué te falta.',
    )
    expect(SESSIONS_SINCE_NOTE).toBe('Contamos desde mayo de 2026')
  })

  it('ninguna palabra prohibida en lo que se exporta', () => {
    const all = [
      ...Object.values(ACHIEVEMENT_NAMES),
      ...Object.values(ACHIEVEMENT_KIND_LABELS),
      ...Object.values(ACHIEVEMENT_DESCRIPTIONS),
      MIS_HAZANAS_TITLE,
      MIS_HAZANAS_INTRO,
      SESSIONS_SINCE_NOTE,
    ].join(' ')
    expect(all).not.toMatch(/b[uú]ho|racha|\bclase|ranking|promo|wrapped/i)
  })

  it('el archivo de palabras es puro y no usa las palabras prohibidas', () => {
    const source = readFileSync(join(__dirname, '..', 'achievement-copy.ts'), 'utf8')
    expect(source).not.toMatch(/b[uú]ho|ranking|promo|wrapped|\bclase/i)
    expect(source).not.toMatch(/document|window|console|getContext/)
  })
})

describe('visibleMedals', () => {
  it('con la gamificación prendida son las cuatro, en orden', () => {
    expect(visibleMedals(TODO)).toEqual(['tenure', 'sessions', 'specials', 'podium'])
  })

  it('con la gamificación apagada no hay moneda de podio', () => {
    expect(visibleMedals({ ...TODO, podiumsEnabled: false })).toEqual([
      'tenure',
      'sessions',
      'specials',
    ])
  })
})

describe('antigüedad en palabras', () => {
  it('meses hasta el año y años después', () => {
    expect(tenureText(1)).toBe('1 mes')
    expect(tenureText(3)).toBe('3 meses')
    expect(tenureText(11)).toBe('11 meses')
    expect(tenureText(12)).toBe('1 año')
    expect(tenureText(25)).toBe('2 años')
    expect(tenureText(36)).toBe('3 años')
  })

  it('la contramarca va en minúscula', () => {
    expect(tenureFace(3)).toEqual({ value: '3', unit: 'meses' })
    expect(tenureFace(1)).toEqual({ value: '1', unit: 'mes' })
    expect(tenureFace(12)).toEqual({ value: '1', unit: 'año' })
    expect(tenureFace(24)).toEqual({ value: '2', unit: 'años' })
  })
})

describe('coinFace y coinMetalValue (D-06, D-07, D-09)', () => {
  it('el alumno con todo', () => {
    expect(coinFace('tenure', TODO.medals)).toEqual({ value: '2', unit: 'años' })
    expect(coinFace('sessions', TODO.medals)).toEqual({ value: '100', unit: '' })
    expect(coinFace('specials', TODO.medals)).toEqual({ value: '×3', unit: '' })
    expect(coinFace('podium', TODO.medals)).toEqual({ value: '×4', unit: '' })
  })

  it('el alumno nuevo ve ×0 en las cuatro', () => {
    for (const key of MEDAL_ORDER) {
      expect(coinFace(key, NUEVO.medals)).toEqual({ value: '×0', unit: '' })
    }
  })

  it('antigüedad en meses y en un año justo', () => {
    expect(coinFace('tenure', INTERMEDIO.medals)).toEqual({ value: '6', unit: 'meses' })
    const doce = {
      ...INTERMEDIO.medals,
      tenure: { ...stepMedal({ step: 12, shareRef: 1000012 }), months: 12 },
    }
    expect(coinFace('tenure', doce)).toEqual({ value: '1', unit: 'año' })
  })

  it('el valor del metal es el escalón o la cantidad, y null si no se ganó', () => {
    expect(coinMetalValue('tenure', TODO.medals)).toBe(24)
    expect(coinMetalValue('sessions', TODO.medals)).toBe(100)
    expect(coinMetalValue('specials', TODO.medals)).toBe(3)
    expect(coinMetalValue('podium', TODO.medals)).toBe(4)
    for (const key of MEDAL_ORDER) {
      expect(coinMetalValue(key, NUEVO.medals)).toBeNull()
    }
  })
})

describe('medalStatus', () => {
  it('el alumno con todo', () => {
    expect(medalStatus('tenure', TODO.medals)).toBe('2 años en El Templo')
    expect(medalStatus('sessions', TODO.medals)).toBe('130 sesiones · escalón de 100')
    expect(medalStatus('specials', TODO.medals)).toBe('3 actividades especiales')
    expect(medalStatus('podium', TODO.medals)).toBe('4 podios en tu sede')
  })

  it('el alumno intermedio', () => {
    expect(medalStatus('tenure', INTERMEDIO.medals)).toBe('6 meses en El Templo')
    expect(medalStatus('sessions', INTERMEDIO.medals)).toBe('62 sesiones · escalón de 50')
    expect(medalStatus('specials', INTERMEDIO.medals)).toBe('Todavía no fuiste a ninguna')
    expect(medalStatus('podium', INTERMEDIO.medals)).toBe('1 podio en tu sede')
  })

  it('el alumno nuevo, con los singulares', () => {
    expect(medalStatus('tenure', NUEVO.medals)).toBe('1 mes en El Templo')
    expect(medalStatus('sessions', NUEVO.medals)).toBe('7 sesiones')
    expect(medalStatus('podium', NUEVO.medals)).toBe('Todavía sin podio')
    const una = { ...NUEVO.medals, sessions: countMedal(1, { nextStep: 25, missing: 24 }) }
    expect(medalStatus('sessions', una)).toBe('1 sesión')
    const unaEspecial = {
      ...NUEVO.medals,
      specials: countMedal(1, { step: 1, nextStep: 5, missing: 4, shareRef: 3000001 }),
    }
    expect(medalStatus('specials', unaEspecial)).toBe('1 actividad especial')
  })
})

describe('medalMissing (D-15)', () => {
  it('el alumno con todo', () => {
    expect(medalMissing('tenure', TODO.medals)).toBe('Te faltan 11 meses para los 3 años')
    expect(medalMissing('sessions', TODO.medals)).toBe('Te faltan 20 sesiones para las 150')
    expect(medalMissing('specials', TODO.medals)).toBe('Te faltan 2 para las 5')
  })

  it('el alumno intermedio', () => {
    expect(medalMissing('tenure', INTERMEDIO.medals)).toBe('Te faltan 6 meses para el año')
    expect(medalMissing('sessions', INTERMEDIO.medals)).toBe('Te faltan 38 sesiones para las 100')
    expect(medalMissing('specials', INTERMEDIO.medals)).toBe(
      'Te falta 1: anotate en la próxima actividad especial de la grilla',
    )
  })

  it('el alumno nuevo', () => {
    expect(medalMissing('tenure', NUEVO.medals)).toBe('Te faltan 2 meses para los 3 meses')
    expect(medalMissing('sessions', NUEVO.medals)).toBe('Te faltan 18 sesiones para las 25')
    expect(medalMissing('podium', NUEVO.medals)).toBe(
      'Sumá Aura en la semana para entrar a los 3 primeros de tu sede',
    )
  })

  it('un mes antes del año, y una sesión antes del escalón, van en singular', () => {
    const casi = {
      ...INTERMEDIO.medals,
      tenure: {
        ...stepMedal({ step: 6, nextStep: 12, missing: 1, shareRef: 1000006 }),
        months: 11,
      },
      sessions: countMedal(24, { nextStep: 25, missing: 1 }),
      specials: countMedal(4, { step: 1, nextStep: 5, missing: 1, shareRef: 3000001 }),
    }
    expect(medalMissing('tenure', casi)).toBe('Te falta 1 mes para el año')
    expect(medalMissing('sessions', casi)).toBe('Te falta 1 sesión para las 25')
    expect(medalMissing('specials', casi)).toBe('Te falta 1 para las 5')
  })

  it('el podio dice el último, no la posición en vivo', () => {
    expect(medalMissing('podium', TODO.medals)).toBe('Último: 2.º de la semana del 30 de noviembre')
    expect(medalMissing('podium', INTERMEDIO.medals)).toBe('Último: 1.º del mes de noviembre')
  })

  it('con el último escalón no falta nada', () => {
    const tope = {
      ...TODO.medals,
      sessions: countMedal(230, { step: 200, shareRef: 2000200 }),
      specials: countMedal(30, { step: 25, shareRef: 3000025 }),
    }
    expect(medalMissing('sessions', tope)).toBeNull()
    expect(medalMissing('specials', tope)).toBeNull()
    expect(medalProgress('sessions', tope)).toBe(100)
    expect(medalProgress('specials', tope)).toBe(100)
  })
})

describe('medalProgress y medalNote', () => {
  it('el porcentaje del camino entre el escalón actual y el siguiente', () => {
    expect(medalProgress('sessions', TODO.medals)).toBe(60)
    expect(medalProgress('sessions', INTERMEDIO.medals)).toBe(24)
    expect(medalProgress('sessions', NUEVO.medals)).toBe(28)
    expect(medalProgress('specials', TODO.medals)).toBe(50)
    expect(medalProgress('specials', NUEVO.medals)).toBe(0)
    expect(medalProgress('tenure', NUEVO.medals)).toBe(33)
  })

  it('el podio no lleva barra', () => {
    expect(medalProgress('podium', TODO.medals)).toBeNull()
    expect(medalProgress('podium', NUEVO.medals)).toBeNull()
  })

  it('la aclaración de mayo va solo en sesiones', () => {
    expect(medalNote('sessions')).toBe('Contamos desde mayo de 2026')
    expect(medalNote('tenure')).toBeNull()
    expect(medalNote('specials')).toBeNull()
    expect(medalNote('podium')).toBeNull()
  })
})

describe('compartir y el monto del Aura (D-18)', () => {
  it('el monto sale del servidor, nunca un 2 escrito', () => {
    expect(shareCaption(false, 2)).toEqual({ label: 'Compartir', pick: '+2' })
    expect(shareCaption(false, 3).pick).toBe('+3')
  })

  it('sin Aura no se promete nada', () => {
    expect(shareCaption(false, null)).toEqual({ label: 'Compartir', pick: null })
    expect(shareCaption(false, 0).pick).toBeNull()
    expect(sharedNote(null)).toBeNull()
  })

  it('ya compartida: sin el +N a elegir y con la nota', () => {
    expect(shareCaption(true, 2)).toEqual({ label: 'Compartir', pick: null })
    expect(sharedNote(2)).toBe('Ya sumaste el +2')
    expect(sharedNote(5)).toBe('Ya sumaste el +5')
  })
})

describe('podios en palabras', () => {
  it('título, período y puesto', () => {
    expect(podiumTitle(WEEK_PODIUM)).toBe('Podio de la semana')
    expect(podiumTitle(MONTH_PODIUM)).toBe('Podio del mes')
    expect(podiumPeriodText(WEEK_PODIUM)).toBe('del 30 de noviembre al 6 de diciembre')
    expect(podiumPeriodText(MONTH_PODIUM)).toBe('de noviembre de 2026')
    expect(podiumPeriodText({ ...WEEK_PODIUM, start: '2026-11-16', end: '2026-11-22' })).toBe(
      'del 16 al 22 de noviembre',
    )
    expect(podiumPeriodText({ ...WEEK_PODIUM, start: '2026-12-28', end: '2027-01-03' })).toBe(
      'del 28 de diciembre al 3 de enero',
    )
    expect(podiumPlace(1)).toBe('1.º')
    expect(podiumPlace(2)).toBe('2.º')
    expect(podiumPlace(3)).toBe('3.º')
  })

  it('el pie de la pieza: semana, mes y semana que cruza el año', () => {
    expect(podiumFootText(4261130)).toBe('AURA SUMADA · 30 NOV AL 6 DIC')
    expect(podiumFootText(5002611)).toBe('AURA SUMADA · NOVIEMBRE 2026')
    expect(podiumFootText(4251229)).toBe('AURA SUMADA · 29 DIC AL 4 ENE')
  })

  it('un ref que no es de podio no tiene pie', () => {
    expect(podiumFootText(2000100)).toBe('')
    expect(podiumFootText(4261131)).toBe('')
  })
})

describe('noticeCopy (el aviso)', () => {
  it('sesiones', () => {
    expect(noticeCopy('sessions', TODO.medals, 2000100, 2)).toEqual({
      kicker: 'NUEVA HAZAÑA',
      title: '100 sesiones',
      name: 'La Tenaz',
      body: 'Llegaste a 100 sesiones en El Templo. Compartila y sumá Aura.',
      note: 'Contamos desde mayo de 2026.',
      later: 'Ahora no',
    })
  })

  it('especiales, con singular', () => {
    const cinco = noticeCopy('specials', TODO.medals, 3000005, 2)
    expect(cinco?.title).toBe('5 actividades especiales')
    expect(cinco?.name).toBe('La Aventurera')
    expect(cinco?.body).toBe(
      'Fuiste a 5 actividades especiales de la grilla. Compartila y sumá Aura.',
    )
    expect(cinco?.note).toBeNull()
    expect(noticeCopy('specials', TODO.medals, 3000001, 2)?.title).toBe('1 actividad especial')
  })

  it('antigüedad en años y en meses', () => {
    const dos = noticeCopy('tenure', TODO.medals, 1000024, 2)
    expect(dos?.title).toBe('2 años en El Templo')
    expect(dos?.name).toBe('La Histórica')
    expect(dos?.body).toBe('Cumpliste 2 años en El Templo. Compartila y sumá Aura.')
    expect(dos?.note).toBeNull()
    expect(noticeCopy('tenure', INTERMEDIO.medals, 1000006, 2)?.title).toBe('6 meses en El Templo')
  })

  it('podio: usa el período y el puesto del podio de ese ref', () => {
    const copy = noticeCopy('podium', TODO.medals, 4261130, 2)
    expect(copy?.title).toBe('Podio de la semana')
    expect(copy?.name).toBe('La Olímpica')
    expect(copy?.body).toBe(
      'Quedaste 2.º en tu sede por Aura sumada, del 30 de noviembre al 6 de diciembre. Compartila y sumá Aura.',
    )
    expect(copy?.note).toBeNull()
    expect(noticeCopy('podium', TODO.medals, 5002611, 2)?.body).toBe(
      'Quedaste 1.º en tu sede por Aura sumada, de noviembre de 2026. Compartila y sumá Aura.',
    )
  })

  it('sin monto de Aura el cuerpo no promete nada (T-226-25)', () => {
    const copy = noticeCopy('sessions', TODO.medals, 2000100, null)
    expect(copy?.body).toBe('Llegaste a 100 sesiones en El Templo. Compartila.')
    expect(copy?.body).not.toMatch(/Aura/)
  })

  it('un ref que no es de esa moneda o no es del alumno da null', () => {
    expect(noticeCopy('sessions', TODO.medals, 3000005, 2)).toBeNull()
    expect(noticeCopy('podium', TODO.medals, 4261207, 2)).toBeNull()
    expect(noticeCopy('podium', TODO.medals, 2000100, 2)).toBeNull()
  })
})

describe('achievementPieceContent y achievementPendingPiece', () => {
  it('sesiones', () => {
    expect(achievementPieceContent(2000100, TODO)).toEqual({
      kicker: 'LA TENAZ',
      hero: { value: '100', unit: 'SESIONES\nEN EL TEMPLO' },
      exercises: [],
      messageLead: 'Mirá mi hazaña en El Templo.',
    })
  })

  it('un ref que no es del alumno no se arma', () => {
    expect(achievementPieceContent(2000150, TODO)).toBeNull()
    expect(achievementPieceContent(2000025, TODO)).toBeNull()
    expect(achievementPieceContent(4261207, TODO)).toBeNull()
    expect(achievementPieceContent(7, TODO)).toBeNull()
  })

  it('especiales: plural y singular', () => {
    const cinco = {
      ...TODO.medals,
      specials: countMedal(6, { step: 5, nextStep: 10, missing: 4, shareRef: 3000005 }),
    }
    expect(achievementPieceContent(3000005, dataOf(cinco))?.hero).toEqual({
      value: '5',
      unit: 'ACTIVIDADES\nESPECIALES',
    })
    expect(achievementPieceContent(3000001, TODO)?.hero).toEqual({
      value: '1',
      unit: 'ACTIVIDAD\nESPECIAL',
    })
  })

  it('antigüedad: años y meses', () => {
    expect(achievementPieceContent(1000024, TODO)?.hero).toEqual({
      value: '2',
      unit: 'AÑOS\nEN EL TEMPLO',
    })
    expect(achievementPieceContent(1000006, INTERMEDIO)?.hero).toEqual({
      value: '6',
      unit: 'MESES\nEN EL TEMPLO',
    })
    const un = {
      ...INTERMEDIO.medals,
      tenure: { ...stepMedal({ step: 12, shareRef: 1000012 }), months: 12 },
    }
    expect(achievementPieceContent(1000012, dataOf(un))?.hero).toEqual({
      value: '1',
      unit: 'AÑO\nEN EL TEMPLO',
    })
  })

  it('podio: el puesto en grande y semana o mes', () => {
    const semana = achievementPieceContent(4261130, TODO)
    expect(semana?.kicker).toBe('LA OLÍMPICA')
    expect(semana?.hero).toEqual({ value: '2', unit: 'PODIO\nDE LA SEMANA' })
    expect(achievementPieceContent(5002611, TODO)?.hero).toEqual({
      value: '1',
      unit: 'PODIO\nDEL MES',
    })
  })

  it('un menor no comparte: ni escalón ni podio', () => {
    const menor = { ...TODO, canShare: false }
    expect(achievementPieceContent(4261130, menor)).toBeNull()
    expect(achievementPendingPiece(4261130, menor)).toBeNull()
  })

  it('la pieza pendiente lleva la clave, el contenido y no es compacta', () => {
    const piece = achievementPendingPiece(2000100, TODO)
    expect(piece?.key).toEqual({ kind: 'achievement', ref: 2000100 })
    expect(piece?.compact).toBe(false)
    expect(piece?.content.kicker).toBe('LA TENAZ')
    expect(achievementPendingPiece(2000150, TODO)).toBeNull()
  })
})
