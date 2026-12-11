import { describe, it, expect } from 'vitest'
import {
  DEMO_HAZANA_VIEWS,
  DEMO_STUDENT_IDS,
  DEMO_STUDENTS,
  DEMO_WIDTHS,
  defaultNoticeRef,
  demoAchievementPiece,
  parseHazanasDemoQuery,
} from '../demo-hazanas'
import { achievementNoticeOf } from '../achievement-notice'
import { achievementPendingPiece, coinFace } from '../achievement-copy'
import { MEDAL_ORDER, podiumPeriodOfRef } from '../achievement-types'
import type { AchievementsData } from '../achievement-types'

// Fase 226, plan 16: los alumnos de mentira de las hazañas. Todo es DE MENTIRA: ningún alumno real.

function data(id: (typeof DEMO_STUDENT_IDS)[number]): AchievementsData {
  return DEMO_STUDENTS[id].data
}

describe('los alumnos de mentira', () => {
  it('son los cuatro del plan más el de las cifras más anchas', () => {
    expect([...DEMO_STUDENT_IDS]).toEqual(['todo', 'intermedio', 'nuevo', 'menor', 'maximo'])
    expect([...DEMO_HAZANA_VIEWS]).toEqual(['barra', 'hazanas', 'aviso'])
  })

  it('todos tienen Aura por compartir, podios prendidos y el mismo día fijo', () => {
    const days = new Set<string>()
    for (const id of DEMO_STUDENT_IDS) {
      expect(data(id).auraPerShare, id).toBe(2)
      expect(data(id).podiumsEnabled, id).toBe(true)
      days.add(data(id).today)
    }
    expect(days.size).toBe(1)
  })

  it('Sofía: 25 meses, 130 sesiones, 3 especiales y 4 podios', () => {
    const { medals } = data('todo')
    expect(DEMO_STUDENTS.todo.name).toBe('Sofía')
    expect(medals.tenure.months).toBe(25)
    expect(medals.tenure.step).toBe(24)
    expect(medals.sessions.count).toBe(130)
    expect(medals.sessions.step).toBe(100)
    expect(medals.sessions.missing).toBe(20)
    expect(medals.specials.count).toBe(3)
    expect(medals.specials.missing).toBe(2)
    expect(medals.podium.count).toBe(4)
    expect(medals.podium.recent).toHaveLength(4)
  })

  it('Tomás: 6 meses, 62 sesiones, ninguna especial y un podio', () => {
    const { medals } = data('intermedio')
    expect(DEMO_STUDENTS.intermedio.name).toBe('Tomás')
    expect(medals.tenure.step).toBe(6)
    expect(medals.sessions.count).toBe(62)
    expect(medals.sessions.step).toBe(50)
    expect(medals.sessions.missing).toBe(38)
    expect(medals.specials.count).toBe(0)
    expect(medals.specials.shareRef).toBeNull()
    expect(medals.podium.count).toBe(1)
  })

  it('Joaquín: 1 mes, 7 sesiones y nada ganado', () => {
    const { medals } = data('nuevo')
    expect(DEMO_STUDENTS.nuevo.name).toBe('Joaquín')
    expect(medals.tenure.months).toBe(1)
    expect(medals.sessions.count).toBe(7)
    for (const key of ['tenure', 'sessions', 'specials'] as const) {
      expect(medals[key].step, key).toBeNull()
      expect(medals[key].shareRef, key).toBeNull()
    }
    expect(medals.podium.count).toBe(0)
    expect(medals.podium.recent).toEqual([])
  })

  it('el menor no comparte: sin shareRef, sin «nuevo» y sin «compartido», en las monedas y los podios', () => {
    const minor = data('menor')
    expect(minor.canShare).toBe(false)
    for (const key of ['tenure', 'sessions', 'specials'] as const) {
      expect(minor.medals[key].shareRef, key).toBeNull()
      expect(minor.medals[key].isNew, key).toBe(false)
    }
    expect(minor.medals.podium.recent.length).toBeGreaterThan(0)
    for (const item of minor.medals.podium.recent) {
      expect(item.isNew).toBe(false)
      expect(item.shared).toBe(false)
    }
    // Tiene monedas ganadas: se ven, aunque no se compartan.
    expect(minor.medals.sessions.step).not.toBeNull()
    expect(minor.medals.podium.count).toBeGreaterThan(0)
  })

  it('los podios llevan refs válidos: lunes real o mes, y el más nuevo va primero', () => {
    for (const id of DEMO_STUDENT_IDS) {
      const { recent } = data(id).medals.podium
      for (const item of recent) {
        const period = podiumPeriodOfRef(item.ref)
        expect(period, `${id} ${item.ref}`).not.toBeNull()
        expect(period?.kind).toBe(item.kind)
        expect(period?.start).toBe(item.start)
        expect(item.end >= item.start).toBe(true)
      }
      const ends = recent.map((item) => item.end)
      expect(ends).toEqual([...ends].sort().reverse())
    }
  })

  it('el alumno de las cifras anchas tiene las cuatro monedas con dos dígitos y el nombre más largo', () => {
    const { medals } = data('maximo')
    const faces = MEDAL_ORDER.map((key) => coinFace(key, medals))
    expect(faces.map((face) => face.value)).toEqual(['10', '50', '×25', '×12'])
    const longest = Math.max(...DEMO_STUDENT_IDS.map((id) => DEMO_STUDENTS[id].name.length))
    expect(DEMO_STUDENTS.maximo.name.length).toBe(longest)
    expect(DEMO_STUDENTS.maximo.name.length).toBeGreaterThanOrEqual(15)
  })

  it('no hay ids de usuarios ni datos de contacto: solo nombres de pila de ejemplo', () => {
    for (const id of DEMO_STUDENT_IDS) {
      const student = DEMO_STUDENTS[id]
      expect(student.name).toMatch(/^[\p{L} ]+$/u)
      expect(JSON.stringify(student.data)).not.toMatch(/userId|email|@/)
    }
  })
})

describe('parseHazanasDemoQuery', () => {
  it('por defecto: la barra, Sofía, sin aviso y sin ancho pedido', () => {
    expect(parseHazanasDemoQuery({})).toEqual({
      vista: 'barra',
      alumno: 'todo',
      aviso: null,
      ancho: null,
    })
  })

  it('lee la vista, el alumno y el ancho; un valor inválido cae al suyo, cada uno por su cuenta', () => {
    expect(parseHazanasDemoQuery({ vista: 'hazanas', alumno: 'menor', ancho: '320' })).toEqual({
      vista: 'hazanas',
      alumno: 'menor',
      aviso: null,
      ancho: 320,
    })
    expect(parseHazanasDemoQuery({ vista: 'otra', alumno: 'intermedio' })).toMatchObject({
      vista: 'barra',
      alumno: 'intermedio',
    })
    expect(parseHazanasDemoQuery({ vista: 'aviso', alumno: 'nadie' })).toMatchObject({
      vista: 'aviso',
      alumno: 'todo',
    })
    for (const ancho of ['0', '361', 'ancho', '', undefined, 360, null]) {
      expect(parseHazanasDemoQuery({ ancho }).ancho, String(ancho)).toBeNull()
    }
    for (const ancho of DEMO_WIDTHS) {
      expect(parseHazanasDemoQuery({ ancho: String(ancho) }).ancho).toBe(ancho)
    }
  })

  it('un parámetro repetido toma el primero', () => {
    expect(parseHazanasDemoQuery({ vista: ['aviso', 'barra'], alumno: ['nuevo', 'todo'] })).toEqual(
      { vista: 'aviso', alumno: 'nuevo', aviso: null, ancho: null },
    )
  })

  it('el aviso se acepta solo si es una hazaña del alumno pedido (la valida achievementNoticeOf)', () => {
    const sessionsRef = String(data('todo').medals.sessions.shareRef)
    expect(parseHazanasDemoQuery({ alumno: 'todo', aviso: sessionsRef }).aviso).toBe(
      Number(sessionsRef),
    )
    // Un podio propio también.
    const podiumRef = data('todo').medals.podium.recent[0]?.ref ?? 0
    expect(parseHazanasDemoQuery({ alumno: 'todo', aviso: String(podiumRef) }).aviso).toBe(
      podiumRef,
    )
  })

  it('el aviso ajeno, viejo, mal formado o de un menor queda en null', () => {
    // El escalón de 100 es de Sofía: Tomás está en el de 50.
    expect(parseHazanasDemoQuery({ alumno: 'intermedio', aviso: '2000100' }).aviso).toBeNull()
    // Un escalón que Sofía ya pasó.
    expect(parseHazanasDemoQuery({ alumno: 'todo', aviso: '2000025' }).aviso).toBeNull()
    for (const aviso of ['abc', '-1', '2000100.5', '1e6', '', '0', '99999999999', undefined]) {
      expect(parseHazanasDemoQuery({ aviso }).aviso, String(aviso)).toBeNull()
    }
    // El menor no tiene aviso aunque la hazaña exista.
    const minorRef = data('menor').medals.sessions.step
    expect(minorRef).not.toBeNull()
    expect(parseHazanasDemoQuery({ alumno: 'menor', aviso: '2000025' }).aviso).toBeNull()
  })
})

describe('defaultNoticeRef', () => {
  it('es el escalón de sesiones cuando el alumno puede compartirlo', () => {
    expect(defaultNoticeRef('todo')).toBe(2000100)
    expect(defaultNoticeRef('intermedio')).toBe(2000050)
    expect(defaultNoticeRef('maximo')).toBe(2000050)
  })

  it('es null sin escalón o para un menor', () => {
    expect(defaultNoticeRef('nuevo')).toBeNull()
    expect(defaultNoticeRef('menor')).toBeNull()
  })

  it('siempre arma un aviso real con achievementNoticeOf', () => {
    for (const id of DEMO_STUDENT_IDS) {
      const ref = defaultNoticeRef(id)
      if (ref === null) continue
      expect(achievementNoticeOf(ref, data(id)), id).not.toBeNull()
    }
  })
})

describe('demoAchievementPiece', () => {
  it('sesiones, antigüedad y especiales usan el shareRef de Sofía', () => {
    const { medals } = data('todo')
    expect(demoAchievementPiece('sesiones').key).toEqual({
      kind: 'achievement',
      ref: medals.sessions.shareRef,
    })
    expect(demoAchievementPiece('antiguedad').key.ref).toBe(medals.tenure.shareRef)
    expect(demoAchievementPiece('especiales').key.ref).toBe(medals.specials.shareRef)
  })

  it('podio usa el podio más nuevo de Sofía', () => {
    expect(demoAchievementPiece('podio').key.ref).toBe(data('todo').medals.podium.recent[0]?.ref)
  })

  it('es lo mismo que arma achievementPendingPiece (el camino real)', () => {
    const piece = demoAchievementPiece('sesiones')
    expect(piece).toEqual(achievementPendingPiece(piece.key.ref, data('todo')))
  })

  it('cada llamada da el mismo contenido y sin ejercicios', () => {
    for (const kind of ['sesiones', 'antiguedad', 'especiales', 'podio'] as const) {
      expect(demoAchievementPiece(kind).content).toEqual(demoAchievementPiece(kind).content)
      expect(demoAchievementPiece(kind).content.exercises).toEqual([])
    }
  })
})
