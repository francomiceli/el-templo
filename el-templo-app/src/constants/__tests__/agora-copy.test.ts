import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import * as copy from '../agora-copy'
import {
  AGORA_COPY,
  AGORA_COVER_COPY,
  agoraDotLabel,
  meAria,
  meNoAura,
  meNoRankAria,
  meOtherBranch,
  meTied,
  moreTied,
  pastCountText,
  periodGroupAria,
  periodNextAria,
  periodPrevAria,
  periodRuleReset,
  periodTitle,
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

  it('portada (sketch 050): la línea de arriba, el enlace corto y el aviso sin encuentros', () => {
    expect(AGORA_COVER_COPY.tagline).toBe('la plaza de El Templo')
    expect(copy.seeAllShort(2)).toBe('Ver los 2')
    expect(copy.seeAllEncuentros(2)).toBe('Ver los 2 encuentros')
    expect(AGORA_COVER_COPY.seePastShort).toBe('Ya pasaron')
    expect(AGORA_COVER_COPY.noUpcomingTitle).toBe('Ninguno por ahora')
  })

  it('puesto, corte y fila de un alumno', () => {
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
  it('rótulo del centro de la barra', () => {
    expect(periodTitle('week', 'esta')).toBe('Esta semana')
    expect(periodTitle('week', 'pasada')).toBe('Semana pasada')
    expect(periodTitle('month', 'esta')).toBe('Este mes')
    expect(periodTitle('month', 'pasada')).toBe('Mes pasado')
  })

  it('nombres accesibles de la barra', () => {
    expect(periodGroupAria('week')).toBe('Semana del Olimpo')
    expect(periodGroupAria('month')).toBe('Mes del Olimpo')
    expect(periodPrevAria('week')).toBe('Semana anterior')
    expect(periodPrevAria('month')).toBe('Mes anterior')
    expect(periodNextAria('week')).toBe('Semana siguiente')
    expect(periodNextAria('month')).toBe('Mes siguiente')
  })

  it('cuándo se reinicia', () => {
    expect(periodRuleReset('week')).toBe('Se reinicia cada lunes.')
    expect(periodRuleReset('month')).toBe('Se reinicia el día 1 de cada mes.')
  })

  it('fila propia sin Aura', () => {
    expect(meNoAura('week', 'esta')).toBe('sin Aura todavía')
    expect(meNoAura('week', 'pasada')).toBe('sin Aura esa semana')
    expect(meNoAura('month', 'esta')).toBe('sin Aura todavía')
    expect(meNoAura('month', 'pasada')).toBe('sin Aura ese mes')
    expect(meNoRankAria('week')).toBe('Todavía no tenés puesto esta semana')
    expect(meNoRankAria('month')).toBe('Todavía no tenés puesto este mes')
  })

  it('nada de lo mensual nombra el lunes', () => {
    const month = [
      periodTitle('month', 'esta'),
      periodTitle('month', 'pasada'),
      periodGroupAria('month'),
      periodPrevAria('month'),
      periodNextAria('month'),
      periodRuleReset('month'),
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
    expect(AGORA_COPY.emptyBody).toBe('Sumá Aura y subí al Olimpo.')
    expect(copy.emptyPeriodTitle('week')).toBe('Esta semana todavía no hay nadie')
    expect(copy.emptyPeriodTitle('month')).toBe('Este mes todavía no hay nadie')
    expect(copy.seeLastPeriod('week')).toBe('Ver la semana pasada')
    expect(copy.seeLastPeriod('month')).toBe('Ver el mes pasado')
    expect(copy.emptyLastPeriod('week')).toBe('La semana pasada no hubo nadie en esta tabla.')
    expect(copy.emptyLastPeriod('month')).toBe('El mes pasado no hubo nadie en esta tabla.')
    expect(copy.periodAnnounce('week', 'esta')).toBe('esta semana')
    expect(copy.periodAnnounce('week', 'pasada')).toBe('semana pasada')
    expect(copy.periodAnnounce('month', 'esta')).toBe('este mes')
    expect(copy.periodAnnounce('month', 'pasada')).toBe('mes pasado')
    expect(copy.boardAnnounce('Aura recibida', 'Mario Bravo', 'esta semana')).toBe(
      'Aura recibida, Mario Bravo, esta semana',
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
        samples.push(periodTitle(kind, key), meNoAura(kind, key))
      }
      samples.push(
        periodGroupAria(kind),
        periodPrevAria(kind),
        periodNextAria(kind),
        periodRuleReset(kind),
        meNoRankAria(kind),
      )
    }
    for (const pastKind of ['anotados', 'fueron'] as const) {
      for (const n of [0, 1, 5]) samples.push(pastCountText(pastKind, n))
    }
    expect(samples.length).toBeGreaterThan(30)
    for (const text of samples) {
      expect(text.toLowerCase(), text).not.toContain(FORBIDDEN)
    }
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
