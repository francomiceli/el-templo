import { describe, it, expect } from 'vitest'
import { ORACULO_TAB_LABEL } from 'src/constants/oraculo-copy'
import { ORACULO_HOME_ROUTE_NAME } from 'src/utils/nav-tabs'
import { EMPEZA_ACA_SLIDES, type EmpezaAcaSlide } from '../empeza-aca-content'

// Fase 220 (plan 05, propuestas 9 y 10, DP-27, DP-30): las historias nombraban las pestañas
// viejas ("Planes", "Ver la Guía"). Los dos textos nuevos son [BORRADOR] hasta que Franco los
// confirme.

function slideById(id: string): EmpezaAcaSlide {
  const slide = EMPEZA_ACA_SLIDES.find((s) => s.id === id)
  if (!slide) throw new Error(`No existe la historia "${id}"`)
  return slide
}

function allTexts(slide: EmpezaAcaSlide): string[] {
  const texts: string[] = [slide.kicker, slide.title]
  if (slide.footnote) texts.push(slide.footnote)
  if (slide.tapHint) texts.push(slide.tapHint)
  if (slide.type === 'text') {
    texts.push(...(slide.body ?? []))
    for (const b of slide.bullets ?? []) texts.push(b.bold, b.rest)
  } else if (slide.type === 'blocks') {
    for (const b of slide.blocks) texts.push(b.label, b.description)
  } else if (slide.type === 'levels') {
    for (const l of slide.levels) texts.push(l.phrase)
  } else {
    texts.push(...(slide.body ?? []), slide.cta.label)
    if (slide.secondaryCta) texts.push(slide.secondaryCta.label)
  }
  return texts
}

describe('empeza-aca-content: estructura', () => {
  it('las historias son las mismas y en el mismo orden', () => {
    expect(EMPEZA_ACA_SLIDES.map((s) => s.id)).toEqual([
      'bienvenida',
      'semana',
      'clase',
      'niveles',
      'avanzar',
      'app',
      'cierre',
    ])
  })
})

describe('empeza-aca-content: historia "Todo en tu bolsillo" (propuesta 10)', () => {
  const app = slideById('app')
  const bullets = app.type === 'text' ? (app.bullets ?? []) : []

  it('los rótulos en negrita son Reservas, Dar el presente, Entrenar y Oráculo', () => {
    expect(bullets.map((b) => b.bold)).toEqual([
      'Reservas',
      'Dar el presente',
      'Entrenar',
      ORACULO_TAB_LABEL,
    ])
  })

  it('ningún rótulo es "Planes" ni "Guía", y no se suma un punto para Ágora', () => {
    expect(bullets).toHaveLength(4)
    for (const b of bullets) {
      expect(b.bold).not.toBe('Planes')
      expect(b.bold).not.toBe('Guía')
      expect(b.bold).not.toBe('Ágora')
    }
  })

  it('el cuarto punto dice lo de Oráculo [BORRADOR]', () => {
    expect(bullets[3]?.rest).toBe(
      ' — tu plan, nuestra oferta de suscripciones para entrenar presencialmente o desde donde te encuentres, esta guía y tus músculos.',
    )
  })
})

describe('empeza-aca-content: cierre (propuesta 9, DP-27, DP-30)', () => {
  const cierre = slideById('cierre')

  it('es la historia con botones y el principal no cambió', () => {
    expect(cierre.type).toBe('cta')
    if (cierre.type !== 'cta') return
    expect(cierre.cta).toEqual({ label: 'Reservá tu próxima clase', routeName: 'reservas' })
  })

  it('el botón secundario dice "Ir a Oráculo" y lleva a la portada', () => {
    if (cierre.type !== 'cta') throw new Error('el cierre tiene que ser de tipo cta')
    expect(cierre.secondaryCta).toEqual({
      label: 'Ir a Oráculo',
      routeName: ORACULO_HOME_ROUTE_NAME,
    })
    expect(cierre.secondaryCta?.label).toContain(ORACULO_TAB_LABEL)
  })
})

describe('empeza-aca-content: ningún texto nombra las pestañas viejas', () => {
  it('ni "Ver la Guía", ni "pestaña Planes", ni "ranking"', () => {
    const texts = EMPEZA_ACA_SLIDES.flatMap(allTexts)
    expect(texts.length).toBeGreaterThan(20)
    for (const text of texts) {
      expect(text).not.toContain('Ver la Guía')
      expect(text).not.toContain('pestaña Planes')
      expect(text.toLowerCase()).not.toContain('ranking')
    }
  })
})
