import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as copy from '../agora-copy'
import {
  AGORA_COPY,
  AGORA_COVER_COPY,
  agoraDotLabel,
  breakdownAmount,
  breakdownLineAria,
  breakdownOpenAria,
  breakdownTitle,
  meAria,
  meNoAura,
  meNoRankAria,
  meOtherBranch,
  meTied,
  moreTied,
  pastCountText,
  periodRuleReset,
  periodShort,
  rankLabel,
  rowAria,
  upcomingCount,
} from '../agora-copy'

/** La palabra que no puede aparecer en ningún texto, armada por partes para que ningún grep la encuentre. */
const FORBIDDEN = ['ran', 'king'].join('')

/** Recorre una constante y junta todos los textos (anidados). */
function collectTexts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value)
  } else if (Array.isArray(value)) {
    for (const item of value as unknown[]) collectTexts(item, out)
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) collectTexts(item, out)
  }
  return out
}

describe('agora-copy: textos del UI-SPEC', () => {
  it('textos fijos', () => {
    expect(AGORA_COPY.me).toBe('Vos')
    expect(AGORA_COPY.ruleTie).toBe('Si dos tienen la misma Aura, comparten el puesto.')
    // Sketch 050: la novedad es solo el punto, sin la palabra "Nuevo".
    expect(Object.keys(AGORA_COPY)).not.toContain('newLabel')
    expect(AGORA_COPY.encuentrosTitle).toBe('Encuentros')
    expect(AGORA_COPY.upcomingListAria).toBe('Próximos encuentros')
    expect(AGORA_COPY.encuentrosLoading).toBe('Cargando los encuentros')
    expect(AGORA_COPY.noUpcomingTitle).toBe('No hay encuentros próximos')
    expect(AGORA_COPY.noUpcomingBody).toBe('Cuando se publique uno lo vas a ver acá.')
    expect(AGORA_COPY.encuentrosLoadError).toBe('No pudimos cargar los encuentros.')
    expect(AGORA_COPY.pastTitle).toBe('Encuentros que ya pasaron')
    expect(AGORA_COPY.tablesAria).toBe('Tablas del Olimpo')
    expect(AGORA_COPY.scopesAria).toBe('Sede')
    expect(AGORA_COPY.ruleButtonAria).toBe('Cómo se arma esta tabla')
    expect(AGORA_COPY.ruleLead).toBe('Cómo se arma.')
    expect(AGORA_COPY.ruleCut).toBe(
      'La tabla muestra 10: si un empate no entra completo, aparece primero quien llegó antes a esa Aura.',
    )
  })

  it('desglose de una fila (2026-12-08): título, botón, signo de cada renglón y su lectura', () => {
    expect(breakdownTitle('Martina G.')).toBe('El Aura de Martina G.')
    expect(breakdownOpenAria('Martina G.')).toBe('Ver de dónde sale el Aura de Martina G.')
    expect(AGORA_COPY.breakdownMineTitle).toBe('Tu Aura')
    expect(AGORA_COPY.breakdownMineAria).toBe('Ver de dónde sale tu Aura')
    // Franco (2026-12-08): sin frase que avise que las filas se tocan.
    expect(Object.keys(AGORA_COPY)).not.toContain('breakdownHint')
    expect(AGORA_COPY.breakdownTotal).toBe('Total')
    expect(breakdownAmount(20)).toBe('+20')
    expect(breakdownAmount(1250)).toBe('+1.250')
    // El menos es el tipográfico (U+2212), no el guion.
    expect(breakdownAmount(-5)).toBe('\u22125')
    expect(breakdownLineAria('Asistencia a clase', 20)).toBe('Asistencia a clase: más 20 de Aura')
    expect(breakdownLineAria('Caminata (anulada)', -10)).toBe(
      'Caminata (anulada): menos 10 de Aura',
    )
  })

  it('portada (sketch 050): la línea de arriba, el enlace corto y el aviso sin encuentros', () => {
    expect(AGORA_COVER_COPY.tagline).toBe('la plaza de El Templo')
    expect(copy.seeAllShort(2)).toBe('Ver los 2')
    expect(copy.seeAllEncuentros(2)).toBe('Ver los 2 encuentros')
    expect(AGORA_COVER_COPY.seePastShort).toBe('Ya pasaron')
    expect(AGORA_COVER_COPY.noUpcomingTitle).toBe('Ninguno por ahora')
  })

  it('puesto, corte y fila de una persona', () => {
    expect(rankLabel(1)).toBe('1.º')
    expect(rankLabel(134)).toBe('134.º')
    expect(moreTied(15, 2)).toBe('y 15 más con 2 de Aura')
    expect(moreTied(1, 2)).toBe('y 1 más con 2 de Aura')
    expect(rowAria({ rank: 1, name: 'Martina G.', aura: 8, shared: false })).toBe(
      'Puesto 1: Martina G., 8 de Aura',
    )
    expect(rowAria({ rank: 2, name: 'Sofía R.', aura: 40, shared: true })).toBe(
      'Puesto 2, compartido: Sofía R., 40 de Aura',
    )
  })

  it('fila propia', () => {
    expect(meTied(1)).toBe('con 1 más')
    expect(meTied(16)).toBe('con 16 más')
    expect(meOtherBranch('Mario Bravo')).toBe('Tu Aura suma en Mario Bravo.')
    expect(meAria({ rank: 34, aura: 15, tiedWith: 0 })).toBe('Tu puesto: 34, 15 de Aura')
    expect(meAria({ rank: 14, aura: 15, tiedWith: 1 })).toBe(
      'Tu puesto: 14, compartido con 1 más, 15 de Aura',
    )
  })

  it('el punto del botón Ágora tiene texto para lector de pantalla (221 D-24)', () => {
    expect(agoraDotLabel(1)).toBe('Novedad: encuentro nuevo')
    expect(agoraDotLabel(4)).toBe('Novedades: 4 encuentros nuevos')
  })

  it('encuentros: contador de próximos y cuántos fueron o se anotaron', () => {
    expect(upcomingCount(1)).toBe('1 próximo')
    expect(upcomingCount(3)).toBe('3 próximos')
    expect(pastCountText('anotados', 18)).toBe('anotados')
    expect(pastCountText('anotados', 1)).toBe('anotado')
    expect(pastCountText('anotados', 0)).toBe('Nadie se anotó')
    expect(pastCountText('fueron', 16)).toBe('fueron')
    expect(pastCountText('fueron', 1)).toBe('fue')
    expect(pastCountText('fueron', 0)).toBe('Nadie fue')
  })
})

describe('agora-copy: un texto por tipo de período (D-29)', () => {
  it('sketch 051: el renglón del tiempo y la palabra de cada período en el selector', () => {
    expect(periodShort('week')).toBe('Semana')
    expect(periodShort('month')).toBe('Mes')
    expect(copy.whenNow('week')).toBe('Esta semana')
    expect(copy.whenNow('month', 'diciembre')).toBe('Diciembre')
    expect(copy.whenNow('month')).toBe('Este mes')
    expect(copy.whenCloses('week')).toBe('cierra el domingo')
    expect(copy.whenCloses('month', 31)).toBe('cierra el 31')
    expect(copy.whenCloses('month')).toBeNull()
    expect(AGORA_COPY.whenJustStarted).toBe('recién empieza')
    expect(AGORA_COPY.axesWhatAria).toBe('Qué Aura')
    expect(AGORA_COPY.axesWhenAria).toBe('Cuándo')
  })

  it('cuándo se reinicia', () => {
    expect(periodRuleReset('week')).toBe('Se reinicia cada lunes.')
    expect(periodRuleReset('month')).toBe('Se reinicia el día 1 de cada mes.')
  })

  it('fila propia sin Aura', () => {
    expect(meNoAura('week', 'esta')).toBe('sin Aura esta semana, todavía')
    expect(meNoAura('week', 'pasada')).toBe('sin Aura esa semana')
    expect(meNoAura('month', 'esta')).toBe('sin Aura este mes, todavía')
    expect(meNoAura('month', 'pasada')).toBe('sin Aura ese mes')
    expect(meNoRankAria('week')).toBe('Todavía no tenés puesto esta semana')
    expect(meNoRankAria('month')).toBe('Todavía no tenés puesto este mes')
  })

  it('nada de lo mensual nombra el lunes', () => {
    const month = [
      periodShort('month'),
      copy.whenNow('month', 'diciembre'),
      copy.whenCloses('month', 31) ?? '',
      periodRuleReset('month'),
      copy.nowLabel('month'),
      copy.closedMeNone('month'),
      meNoAura('month', 'esta'),
      meNoAura('month', 'pasada'),
      meNoRankAria('month'),
    ]
    for (const text of month) {
      expect(text, text).not.toMatch(/lunes/i)
      expect(text, text).not.toMatch(/semana/i)
    }
  })
})

describe('agora-copy: lista, vacío y carteles (plan 18)', () => {
  it('textos fijos y por tipo de período', () => {
    expect(AGORA_COPY.olimpoTitle).toBe('Olimpo')
    expect(AGORA_COPY.olimpoLoading).toBe('Cargando el Olimpo')
    expect(AGORA_COPY.olimpoLoadError).toBe('No pudimos cargar el Olimpo.')
    expect(copy.emptyPeriodTitle('week')).toBe('Esta semana todavía no hay nadie')
    expect(copy.emptyPeriodTitle('month')).toBe('Este mes todavía no hay nadie')
    expect(copy.periodAnnounce('week')).toBe('esta semana')
    expect(copy.periodAnnounce('month')).toBe('este mes')
    expect(copy.boardAnnounce('Recibida · semana', 'Mario Bravo', 'esta semana')).toBe(
      'Recibida · semana, Mario Bravo, esta semana',
    )
  })

  it('carteles: nada señala a quien se ocultó', () => {
    const gate = copy.OLIMPO_GATE_COPY
    expect(gate.ocultoCta).toBe('Ir a mi Perfil')
    expect(gate.menorTitle).toBe('El Olimpo es para mayores de 18')
    for (const text of Object.values(gate)) {
      expect(text.toLowerCase(), text).not.toContain('eligieron aparecer')
      expect(text.toLowerCase(), text).not.toContain('ocult')
    }
  })
})

describe('agora-copy: vocabulario', () => {
  it('el recorrido junta textos de las constantes (el test de vocabulario no es vacío)', () => {
    const texts = collectTexts(copy)
    expect(texts.length).toBeGreaterThanOrEqual(3)
    expect(texts).toContain(AGORA_COPY.ruleCut)
  })

  it('ninguna constante ni el resultado de las funciones con valores de ejemplo usa la palabra prohibida', () => {
    const samples: string[] = [
      ...collectTexts(copy),
      rankLabel(1),
      moreTied(15, 2),
      rowAria({ rank: 2, name: 'Sofía R.', aura: 40, shared: true }),
      rowAria({ rank: 1, name: 'Vos', aura: 8, shared: false }),
      meTied(3),
      meOtherBranch('Mario Bravo'),
      meAria({ rank: 14, aura: 15, tiedWith: 1 }),
      meAria({ rank: 3, aura: 25, tiedWith: 0 }),
      upcomingCount(1),
      upcomingCount(3),
      agoraDotLabel(1),
      agoraDotLabel(4),
      copy.seeAllShort(2),
      copy.seeAllShort(30),
      AGORA_COVER_COPY.tagline,
    ]
    for (const kind of ['week', 'month'] as const) {
      for (const key of ['esta', 'pasada'] as const) {
        samples.push(meNoAura(kind, key))
      }
      samples.push(
        periodShort(kind),
        copy.whenNow(kind, 'diciembre'),
        copy.whenCloses(kind, 31) ?? '',
        periodRuleReset(kind),
        meNoRankAria(kind),
        copy.nowLabel(kind),
        copy.closedTitle(kind, 'noviembre'),
        copy.closedDates('23 al 29 de noviembre', 'Mario Bravo'),
        copy.closedMeNone(kind),
        copy.periodAnnounce(kind),
      )
    }
    for (const measure of ['sumada', 'recibida'] as const) {
      samples.push(...copy.podiumRoom(measure).map((p) => p.text))
    }
    samples.push(
      copy.podiumGroup('Lucía', 13),
      copy.podiumAllShare(35, 1),
      copy.scopeButtonAria('Mario Bravo'),
      copy.meGap(1),
      ...copy.podiumMeFirst(3).map((p) => p.text),
      ...copy.podiumMeFirst(null).map((p) => p.text),
      ...copy.emptyInviteParts('Mario Bravo').map((p) => p.text),
      ...copy.closedMe(12, 14).map((p) => p.text),
      ...copy.closedMeNotice(3, 29).map((p) => p.text),
      copy.coverGroupName(21),
    )
    for (const pastKind of ['anotados', 'fueron'] as const) {
      for (const n of [0, 1, 5]) samples.push(pastCountText(pastKind, n))
    }
    expect(samples.length).toBeGreaterThan(30)
    for (const text of samples) {
      expect(text.toLowerCase(), text).not.toContain(FORBIDDEN)
    }
  })
})

describe('agora-copy: el detalle del Olimpo (sketch 051)', () => {
  const text = (parts: Array<{ text: string }>): string => parts.map((p) => p.text).join('')

  it('podio', () => {
    expect(AGORA_COPY.podiumFree).toBe('Libre')
    expect(AGORA_COPY.podiumAria).toBe('Los tres primeros')
    expect(copy.podiumGroup('Lucía', 13)).toBe('Lucía y 13 más')
    expect(copy.podiumAllShare(35, 1)).toBe('35 comparten el 1.º')
    expect(text(copy.podiumRoom('sumada'))).toBe('Hay lugar en el podio. Tu próxima clase te sube.')
    expect(text(copy.podiumRoom('recibida'))).toBe(
      'Hay lugar en el podio. Regalá Aura: quien la recibe sube acá.',
    )
    expect(copy.podiumRoom('sumada')[0]).toEqual({ text: 'Hay lugar en el podio.', kind: 'strong' })
    expect(text(copy.podiumMeFirst(3))).toBe('Vas primero. Le llevás 3 de Aura a quien te sigue.')
    expect(text(copy.podiumMeFirst(null))).toBe('Vas primero.')
    expect(copy.meGap(1)).toBe('A 1 de Aura del puesto de arriba')
  })

  it('pieza quieta', () => {
    expect(copy.closedTitle('week')).toBe('Así terminó la semana pasada')
    expect(copy.closedTitle('month', 'noviembre')).toBe('Así terminó noviembre')
    expect(copy.closedDates('23 al 29 de noviembre', 'Mario Bravo')).toBe(
      '23 al 29 de noviembre · Mario Bravo',
    )
    expect(copy.closedDates('', 'Mario Bravo')).toBe('Mario Bravo')
    expect(text(copy.closedMe(12, 14))).toBe('Terminaste 12.º con 14')
    expect(copy.closedMe(12, 14)[1]).toEqual({ text: '12.º', kind: 'strong' })
    expect(copy.closedMe(12, 14)[3]).toEqual({ text: '14', kind: 'aura' })
    expect(text(copy.closedMeNotice(3, 29))).toBe('Terminaste 3.º entre todas las sedes, con 29')
    expect(copy.closedMeNone('week')).toBe('No sumaste Aura esa semana.')
    expect(copy.closedMeNone('month')).toBe('No sumaste Aura ese mes.')
    expect(copy.nowLabel('week')).toBe('Esta semana')
    expect(copy.nowLabel('month')).toBe('Este mes')
  })

  it('la invitación de la lista vacía nombra la sede', () => {
    expect(text(copy.emptyInviteParts('Mario Bravo'))).toBe(
      'Tu próxima clase te deja 1.º en Mario Bravo.',
    )
  })

  it('hoja de sedes', () => {
    expect(AGORA_COPY.scopeSheetTitle).toBe('Sede')
    expect(AGORA_COPY.scopeMine).toBe('tu sede')
    expect(copy.scopeButtonAria('Mario Bravo')).toBe('Sede: Mario Bravo. Cambiar')
  })

  it('el cartel de quien no tiene plan y el empate de la portada no dicen "alumno"', () => {
    expect(copy.OLIMPO_GATE_COPY.sinPlanTitle).toBe('Para ver el Olimpo necesitás un plan vigente')
    expect(copy.coverGroupName(21)).toBe('21 comparten')
    expect(copy.coverGroupName(8)).toBe('8 comparten')
  })

  it('no quedan los textos de las flechas de período ni del enlace "Ver la semana pasada"', () => {
    for (const name of [
      'periodGroupAria',
      'periodPrevAria',
      'periodNextAria',
      'seeLastPeriod',
      'emptyLastPeriod',
      'periodTitle',
    ]) {
      expect(name in copy, name).toBe(false)
    }
    expect(Object.keys(AGORA_COPY)).not.toContain('emptyBody')
  })
})

describe('agora-copy: ningún texto de Ágora dice "alumno"', () => {
  const ALUMNO = /alumn/i

  it('ni las constantes ni lo que arman las funciones con valores de ejemplo', () => {
    const samples: string[] = [
      ...collectTexts(AGORA_COPY),
      ...collectTexts(AGORA_COVER_COPY),
      ...collectTexts(copy.OLIMPO_GATE_COPY),
      copy.coverGroupName(21),
      copy.coverGroupName(8),
      copy.coverPlaceAria({ rank: 3, name: copy.coverGroupName(21), aura: 5, group: true }),
      copy.podiumGroup('Lucía', 13),
      copy.podiumAllShare(35, 1),
      ...copy.coverNoAuraParts(),
      ...copy.coverEmptyParts('Mario Bravo'),
    ]
    expect(samples.length).toBeGreaterThan(40)
    for (const sample of samples) expect(sample, sample).not.toMatch(ALUMNO)
  })
})

describe('agora-copy: nada sin usar', () => {
  // Cada constante exportada (y cada clave de las que son objetos) tiene al menos un uso en `src/`
  // fuera de los tests y de este archivo: un texto que ya nadie dibuja se borra, no se deja de adorno.
  const SRC = fileURLToPath(new URL('../../', import.meta.url))
  const OWN = fileURLToPath(new URL('../agora-copy.ts', import.meta.url))
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|vue)$/.test(f))
    .map((f) => SRC + f)
    .filter((f) => f !== OWN && !f.includes('/__tests__/'))
  const usage = files.map((f) => readFileSync(f, 'utf8')).join('\n')

  it('el recorrido de archivos encontró código de la app', () => {
    expect(files.length).toBeGreaterThan(100)
    expect(usage.includes('NoveltyDot')).toBe(true)
  })

  it('no quedan las claves de la semana que D-29 reemplazó por funciones del período', () => {
    for (const name of [
      'weekEsta',
      'weekPasada',
      'meNoAuraEsta',
      'meNoAuraPasada',
      'meAriaSinPuesto',
      'ruleReset',
      'weekGroupAria',
      'weekPrevAria',
      'weekNextAria',
      'cardAura',
      'cardAuraAria',
    ]) {
      expect(Object.keys(copy.AGORA_COPY), name).not.toContain(name)
      expect(name in copy, name).toBe(false)
    }
  })

  for (const [name, value] of Object.entries(copy)) {
    if (value !== null && typeof value === 'object') {
      for (const key of Object.keys(value)) {
        it(`${name}.${key} se usa en la app`, () => {
          expect(usage.includes(`${name}.${key}`), `${name}.${key} sin uso`).toBe(true)
        })
      }
    } else {
      it(`${name} se usa en la app`, () => {
        expect(usage.includes(name), `${name} sin uso`).toBe(true)
      })
    }
  }
})
