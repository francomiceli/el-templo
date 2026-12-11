import { describe, expect, it } from 'vitest'
import type { Measure } from '../piece-layout'
import type { PieceInvite } from '../types'
import { DEMO_CASE_IDS, demoInvite, demoSummary } from '../demo-year'
import type { DemoCodeMode } from '../demo-year'
import { layoutYearCard } from '../year-layout'
import { welcomeCardSpec, yearCardSpecs } from '../year-copy'
import type { YearCardSpec } from '../year-types'

/**
 * Foto del layout de las tarjetas del año (fase 225.1, plan 03, criterio 6 de la fase).
 *
 * Se sacó ANTES de tocar `year-layout.ts` y no se vuelve a escribir: si falla, el cambio movió algo
 * de las tarjetas del año y se corrige el código, nunca la foto. Cubre todos los casos de la demo,
 * cada tarjeta, con código normal, código largo y sin código, más los casos sin código ni cuenta
 * (franja ausente) y con cuenta pero sin código.
 */

// Misma medida falsa y determinista de `year-layout.test.ts` (anchos por tipo de carácter).
function charEm(ch: string, geologica: boolean): number {
  if (ch === ' ') return geologica ? 0.26 : 0.28
  if (/[A-ZÁÉÍÓÚÑ0-9✦]/.test(ch)) return geologica ? 0.62 : 0.72
  if (/[a-zñáéíóú]/.test(ch)) return geologica ? 0.53 : 0.58
  return geologica ? 0.3 : 0.35
}

const measure: Measure = (text, font, letterSpacingEm) => {
  const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1])
  const geologica = font.includes('Geologica')
  return [...text].reduce((sum, ch) => sum + size * (charEm(ch, geologica) + letterSpacingEm), 0)
}

const MODES: DemoCodeMode[] = ['normal', 'largo', 'sin']

function specsOf(id: (typeof DEMO_CASE_IDS)[number]): { name: string; spec: YearCardSpec }[] {
  const summary = demoSummary(id)
  if (!summary.eligible) throw new Error(`el caso ${id} de la demo no es elegible`)
  const cards = yearCardSpecs(summary.cards).map((spec) => ({
    name: `tarjeta ${spec.n}`,
    spec,
  }))
  return [...cards, { name: 'tarjeta bienvenida', spec: welcomeCardSpec(summary.tenure) }]
}

describe('foto del layout del año (no se reescribe)', () => {
  for (const id of DEMO_CASE_IDS) {
    for (const { name, spec } of specsOf(id)) {
      for (const mode of MODES) {
        it(`${id} · ${name} · código ${mode}`, () => {
          expect(layoutYearCard(spec, demoInvite(mode), measure)).toMatchSnapshot()
        })
      }
    }
  }

  describe('franja ausente o con solo la cuenta', () => {
    const sinNada: PieceInvite = { code: null, handle: null, accesses: 3, compact: false }
    const soloCuenta: PieceInvite = {
      code: null,
      handle: 'eltemplomdp',
      accesses: 3,
      compact: false,
    }
    const soloCodigo: PieceInvite = { code: 'FRAN-7K2Q', handle: null, accesses: 1, compact: false }

    for (const id of ['medio', 'justo'] as const) {
      for (const { name, spec } of specsOf(id)) {
        it(`${id} · ${name} · sin código ni cuenta`, () => {
          expect(layoutYearCard(spec, sinNada, measure)).toMatchSnapshot()
        })
        it(`${id} · ${name} · cuenta sin código`, () => {
          expect(layoutYearCard(spec, soloCuenta, measure)).toMatchSnapshot()
        })
        it(`${id} · ${name} · código sin cuenta`, () => {
          expect(layoutYearCard(spec, soloCodigo, measure)).toMatchSnapshot()
        })
      }
    }
  })
})
