import { describe, it, expect } from 'vitest'
import {
  nextUnanswered,
  answeredCount,
  checkInAdvice,
  type CheckInAnswers,
} from '../check-in-summary'
import { CHECK_IN_QUESTIONS } from '../../types'

const soreness = CHECK_IN_QUESTIONS.find((q) => q.type === 'soreness')!
const energy = CHECK_IN_QUESTIONS.find((q) => q.type === 'energy')!
const sleep = CHECK_IN_QUESTIONS.find((q) => q.type === 'sleep')!
const ORDERED = [soreness, sleep, energy]

function answers(over: Partial<CheckInAnswers> = {}): CheckInAnswers {
  return { energy: null, soreness: null, sleep: null, ...over }
}

describe('nextUnanswered / answeredCount', () => {
  it('sin respuestas devuelve la primera del orden', () => {
    expect(nextUnanswered(ORDERED, answers())?.type).toBe('soreness')
    expect(answeredCount(ORDERED, answers())).toBe(0)
  })

  it('salta las respondidas y respeta el orden', () => {
    const a = answers({ soreness: { value: 'ninguna', bodyArea: null } })
    expect(nextUnanswered(ORDERED, a)?.type).toBe('sleep')
    expect(answeredCount(ORDERED, a)).toBe(1)
  })

  it('devuelve la primera sin responder aunque haya respondidas más adelante', () => {
    const a = answers({ sleep: { value: 'bien', bodyArea: null } })
    expect(nextUnanswered(ORDERED, a)?.type).toBe('soreness')
  })

  it('con las tres respondidas devuelve null', () => {
    const a = answers({
      energy: { value: 'alto', bodyArea: null },
      soreness: { value: 'ninguna', bodyArea: null },
      sleep: { value: 'ok', bodyArea: null },
    })
    expect(nextUnanswered(ORDERED, a)).toBeNull()
    expect(answeredCount(ORDERED, a)).toBe(3)
  })
})

describe('CHECK_IN_QUESTIONS (UAT D16/D18)', () => {
  it('energía: etiquetas Bajo/Normal/Bien con los valores guardados intactos (T-199-65)', () => {
    expect(energy.options.map((o) => o.label)).toEqual(['Bajo', 'Normal', 'Bien'])
    expect(energy.options.map((o) => o.value)).toEqual(['bajo', 'normal', 'alto'])
  })

  it('las 3 preguntas hablan de hoy', () => {
    for (const q of CHECK_IN_QUESTIONS) expect(q.question).toMatch(/\bhoy\?$/)
  })
})

describe('checkInAdvice', () => {
  it('sin nada negativo → mensaje positivo', () => {
    expect(checkInAdvice(answers())).toEqual({
      text: '¡Hoy estás para darlo todo!',
      tone: 'ok',
    })
    const good = answers({
      energy: { value: 'alto', bodyArea: null },
      soreness: { value: 'leve', bodyArea: 'core' },
      sleep: { value: 'ok', bodyArea: null },
    })
    expect(checkInAdvice(good).tone).toBe('ok')
  })

  it('cada respuesta negativa tiene su consejo', () => {
    expect(checkInAdvice(answers({ energy: { value: 'bajo', bodyArea: null } })).text).toBe(
      'Hoy priorizá la técnica',
    )
    expect(
      checkInAdvice(answers({ soreness: { value: 'moderada', bodyArea: 'piernas' } })).text,
    ).toBe('Considerá movilidad hoy')
    expect(checkInAdvice(answers({ sleep: { value: 'mal', bodyArea: null } })).text).toBe(
      'Escuchá a tu cuerpo hoy',
    )
  })

  it('prioridad: energía baja > molestia moderada > dormiste mal', () => {
    const all = answers({
      energy: { value: 'bajo', bodyArea: null },
      soreness: { value: 'moderada', bodyArea: 'piernas' },
      sleep: { value: 'mal', bodyArea: null },
    })
    expect(checkInAdvice(all)).toEqual({ text: 'Hoy priorizá la técnica', tone: 'care' })
    expect(checkInAdvice({ ...all, energy: { value: 'normal', bodyArea: null } }).text).toBe(
      'Considerá movilidad hoy',
    )
    expect(
      checkInAdvice({
        ...all,
        energy: null,
        soreness: { value: 'leve', bodyArea: 'core' },
      }).text,
    ).toBe('Escuchá a tu cuerpo hoy')
  })
})
