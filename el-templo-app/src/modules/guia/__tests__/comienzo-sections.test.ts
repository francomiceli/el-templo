import { describe, it, expect } from 'vitest'
import { EMPEZA_ACA_SLIDES } from '../empeza-aca-content'
import { COMIENZO_SLIDES, COMIENZO_STEP_TEXTS } from '../comienzo-content'
import {
  COMIENZO_MUSCULOS_SECTION,
  COMIENZO_ROMANS,
  COMIENZO_SECTIONS,
  comienzoOraculoSections,
  comienzoReadAction,
  comienzoSection,
  comienzoSectionFromQuery,
  comienzoSkipMusculos,
} from '../comienzo-sections'

// Fase 222.1 (plan 06, D-07, D-08, DP-6): las siete secciones y qué hace "Leer" en cada una.

function empezaSlide(id: string) {
  const slide = EMPEZA_ACA_SLIDES.find((s) => s.id === id)
  if (!slide) throw new Error(`No existe la historia "${id}"`)
  return slide
}

describe('comienzo-sections: las siete secciones', () => {
  it('romanos, claves y números, en orden', () => {
    expect(COMIENZO_ROMANS).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'])
    expect(COMIENZO_SECTIONS.map((s) => [s.number, s.roman, s.key])).toEqual([
      [1, 'I', 'tu-app'],
      [2, 'II', 'como-es-una-clase'],
      [3, 'III', 'tu-semana'],
      [4, 'IV', 'las-rutas'],
      [5, 'V', 'los-formatos'],
      [6, 'VI', 'tus-musculos'],
      [7, 'VII', 'el-aura'],
    ])
  })

  it('el título y la línea de cada sección son los de la tabla "En la tarjeta"', () => {
    for (const s of COMIENZO_SECTIONS) {
      expect(s.title).toBe(COMIENZO_STEP_TEXTS[s.number].title)
      expect(s.line).toBe(COMIENZO_STEP_TEXTS[s.number].line)
    }
    const iv = COMIENZO_SECTIONS[3]
    expect(iv?.title).toBe('Las rutas')
    expect(iv?.line).toBe('Siempre hay una versión del ejercicio que podés hacer.')
  })

  it('I, IV, V y VII son sus láminas nuevas', () => {
    expect(COMIENZO_SECTIONS[0]?.target).toEqual({ kind: 'slides', slides: COMIENZO_SLIDES.tuApp })
    expect(COMIENZO_SECTIONS[3]?.target).toEqual({ kind: 'slides', slides: COMIENZO_SLIDES.rutas })
    expect(COMIENZO_SECTIONS[4]?.target).toEqual({
      kind: 'slides',
      slides: COMIENZO_SLIDES.formatos,
    })
    expect(COMIENZO_SECTIONS[6]?.target).toEqual({ kind: 'slides', slides: COMIENZO_SLIDES.aura })
    expect(COMIENZO_SLIDES.tuApp).toHaveLength(5)
    expect(COMIENZO_SLIDES.rutas).toHaveLength(3)
    expect(COMIENZO_SLIDES.formatos).toHaveLength(3)
    expect(COMIENZO_SLIDES.aura).toHaveLength(5)
  })

  it('II es la lámina `clase` de "Empezá acá" (el mismo objeto) y su cierre', () => {
    const target = COMIENZO_SECTIONS[1]?.target
    if (target?.kind !== 'slides') throw new Error('la II tiene que ser de láminas')
    expect(target.slides).toHaveLength(2)
    expect(target.slides[0]).toBe(empezaSlide('clase'))
    expect(target.slides[1]?.id).toBe('comienzo-clase-porque')
  })

  it('III es la lámina `semana` de "Empezá acá" (el mismo objeto) y la que explica el plan', () => {
    const target = COMIENZO_SECTIONS[2]?.target
    if (target?.kind !== 'slides') throw new Error('la III tiene que ser de láminas')
    expect(target.slides).toHaveLength(2)
    expect(target.slides[0]).toBe(empezaSlide('semana'))
    expect(target.slides[1]?.id).toBe('comienzo-semana-distinta')
  })

  it('VI no tiene láminas: abre Tus músculos', () => {
    expect(COMIENZO_MUSCULOS_SECTION).toBe(6)
    expect(COMIENZO_SECTIONS[5]?.target).toEqual({ kind: 'route', name: 'tu-cuerpo' })
  })

  it('ningún id de lámina se repite entre las secciones', () => {
    const ids = COMIENZO_SECTIONS.flatMap((s) =>
      s.target.kind === 'slides' ? s.target.slides.map((x) => x.id) : [],
    )
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('comienzo-sections: comienzoSection', () => {
  it('devuelve la sección de 1 a 7', () => {
    for (let n = 1; n <= 7; n++) expect(comienzoSection(n)?.number).toBe(n)
  })

  it.each([[0], [8], [-1], [2.5], [Number.NaN]])('%s → null', (n) => {
    expect(comienzoSection(n)).toBeNull()
  })
})

describe('comienzo-sections: comienzoSectionFromQuery', () => {
  it('una clave con láminas devuelve su sección', () => {
    expect(comienzoSectionFromQuery('las-rutas')?.number).toBe(4)
    expect(comienzoSectionFromQuery('tu-app')?.number).toBe(1)
    expect(comienzoSectionFromQuery('como-es-una-clase')?.number).toBe(2)
    expect(comienzoSectionFromQuery('tu-semana')?.number).toBe(3)
    expect(comienzoSectionFromQuery('los-formatos')?.number).toBe(5)
    expect(comienzoSectionFromQuery('el-aura')?.number).toBe(7)
  })

  it.each([['tus-musculos'], ['x'], [''], [4], [undefined], [null], [['las-rutas']]])(
    '%s → null',
    (value) => {
      expect(comienzoSectionFromQuery(value)).toBeNull()
    },
  )
})

describe('comienzo-sections: comienzoReadAction (qué hace "Leer")', () => {
  it('las secciones con láminas abren el visor con su clave', () => {
    expect(comienzoReadAction(4, true)).toEqual({ kind: 'viewer', key: 'las-rutas' })
    expect(comienzoReadAction(1, false)).toEqual({ kind: 'viewer', key: 'tu-app' })
    expect(comienzoReadAction(7, true)).toEqual({ kind: 'viewer', key: 'el-aura' })
  })

  it('la VI con anatomía abre Tus músculos', () => {
    expect(comienzoReadAction(6, true)).toEqual({ kind: 'route', name: 'tu-cuerpo' })
  })

  it('la VI con anatomía apagada se marca leída (DP-6)', () => {
    expect(comienzoReadAction(6, false)).toEqual({ kind: 'mark-read' })
  })
})

describe('comienzo-sections: comienzoSkipMusculos (DP-6)', () => {
  it('solo al leer la V con anatomía apagada', () => {
    expect(comienzoSkipMusculos(5, false)).toBe(true)
    expect(comienzoSkipMusculos(5, true)).toBe(false)
    expect(comienzoSkipMusculos(4, false)).toBe(false)
    expect(comienzoSkipMusculos(6, false)).toBe(false)
    expect(comienzoSkipMusculos(7, false)).toBe(false)
  })
})

describe('comienzo-sections: comienzoOraculoSections', () => {
  it('con anatomía prendida son las siete', () => {
    expect(comienzoOraculoSections(true).map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('con anatomía apagada son seis y ninguna es la VI', () => {
    const list = comienzoOraculoSections(false)
    expect(list).toHaveLength(6)
    expect(list.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 7])
    expect(list.some((s) => s.number === COMIENZO_MUSCULOS_SECTION)).toBe(false)
  })
})
