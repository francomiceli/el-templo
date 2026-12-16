import { describe, it, expect } from 'vitest'
import { resolveMiTemploSlots, type MiTemploSlotsInput } from '../mi-templo-slots'

// Todo resuelto y OK: el socio tiene plan, hay novedades, sponsors, 3 preguntas y evaluación.
function baseInput(over: Partial<MiTemploSlotsInput> = {}): MiTemploSlotsInput {
  return {
    deadlinePassed: false,
    todayKind: 'presencial-turno',
    novedades: { loaded: true, ok: true, count: 2 },
    mi2026: { loaded: true, ok: true, count: 0 },
    comienzo: { loaded: true, ok: true, count: 0 },
    camino: { loaded: true, ok: true, count: 0 },
    encuentro: { loaded: true, ok: true, count: 1 },
    sponsors: { loaded: true, ok: true, count: 3 },
    checkIn: { settled: true, ok: true, questions: 3 },
    stats: { loaded: true, ok: true, evaluationVisible: true },
    paraVos: { tarjetasSettled: true, memberStateLoaded: true, hasProfile: true },
    hadContent: {},
    ...over,
  }
}

describe('resolveMiTemploSlots', () => {
  describe('Novedades', () => {
    it('no respondió + tuvo contenido la última vez + sin tope: esqueleto', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          novedades: { loaded: false, ok: null, count: 0 },
          hadContent: { novedades: true },
        }),
      )
      expect(s.novedades).toBe('skeleton')
    })

    it('no respondió + no tuvo contenido la última vez: oculta', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          novedades: { loaded: false, ok: null, count: 0 },
          hadContent: { novedades: false },
        }),
      )
      expect(s.novedades).toBe('hidden')
    })

    it('no respondió + sin flag guardado: oculta', () => {
      const s = resolveMiTemploSlots(
        baseInput({ novedades: { loaded: false, ok: null, count: 0 }, hadContent: {} }),
      )
      expect(s.novedades).toBe('hidden')
    })

    it('respondió con ítems: contenido', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.novedades).toBe('content')
    })

    it('respondió vacía: oculta', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          novedades: { loaded: true, ok: true, count: 0 },
          hadContent: { novedades: true },
        }),
      )
      expect(s.novedades).toBe('hidden')
    })

    it('con tope vencido y sin respuesta: oculta aunque la última vez tuvo contenido', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          deadlinePassed: true,
          novedades: { loaded: false, ok: null, count: 0 },
          hadContent: { novedades: true },
        }),
      )
      expect(s.novedades).toBe('hidden')
    })

    it('registra true tras una respuesta buena con ítems y false tras una buena vacía', () => {
      expect(resolveMiTemploSlots(baseInput()).records.novedades).toBe(true)
      const empty = resolveMiTemploSlots(
        baseInput({ novedades: { loaded: true, ok: true, count: 0 } }),
      )
      expect(empty.records.novedades).toBe(false)
    })

    it('error de novedades (ok false) no registra el flag (Pitfall 6)', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          novedades: { loaded: true, ok: false, count: 0 },
          hadContent: { novedades: true },
        }),
      )
      expect(s.records.novedades).toBeUndefined()
      expect('novedades' in s.records).toBe(false)
      expect(s.novedades).toBe('hidden')
    })

    it('refresco fallido con ítems previos muestra el contenido pero no registra', () => {
      const s = resolveMiTemploSlots(
        baseInput({ novedades: { loaded: true, ok: false, count: 2 } }),
      )
      expect(s.novedades).toBe('content')
      expect(s.records.novedades).toBeUndefined()
    })

    it('sin respuesta todavía (loaded false) no registra', () => {
      const s = resolveMiTemploSlots(
        baseInput({ novedades: { loaded: false, ok: null, count: 0 } }),
      )
      expect(s.records.novedades).toBeUndefined()
    })
  })

  describe('Entrada «Tu 2026» (resumen del año)', () => {
    const pending = { loaded: false, ok: null, count: 0 }

    it('sin respuesta y la última vez hubo entrada: esqueleto (no empuja la pila al llegar)', () => {
      const s = resolveMiTemploSlots(baseInput({ mi2026: pending, hadContent: { mi2026: true } }))
      expect(s.mi2026).toBe('skeleton')
    })

    it('sin respuesta y la última vez no hubo entrada (o sin flag): oculta, sin esqueleto', () => {
      expect(
        resolveMiTemploSlots(baseInput({ mi2026: pending, hadContent: { mi2026: false } })).mi2026,
      ).toBe('hidden')
      expect(resolveMiTemploSlots(baseInput({ mi2026: pending })).mi2026).toBe('hidden')
    })

    it('con tope vencido y sin respuesta: oculta aunque la última vez hubo entrada', () => {
      const s = resolveMiTemploSlots(
        baseInput({ deadlinePassed: true, mi2026: pending, hadContent: { mi2026: true } }),
      )
      expect(s.mi2026).toBe('hidden')
    })

    it('respondió bien con entrada (count 1): contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput({ mi2026: { loaded: true, ok: true, count: 1 } }))
      expect(s.mi2026).toBe('content')
      expect(s.records.mi2026).toBe(true)
    })

    it('respondió bien sin entrada (no elegible): oculta y registra false', () => {
      const s = resolveMiTemploSlots(
        baseInput({ mi2026: { loaded: true, ok: true, count: 0 }, hadContent: { mi2026: true } }),
      )
      expect(s.mi2026).toBe('hidden')
      expect(s.records.mi2026).toBe(false)
    })

    it('refresco fallido con dato previo: sigue el contenido y no toca el flag (Pitfall 6)', () => {
      const s = resolveMiTemploSlots(
        baseInput({ mi2026: { loaded: true, ok: false, count: 1 }, hadContent: { mi2026: true } }),
      )
      expect(s.mi2026).toBe('content')
      expect('mi2026' in s.records).toBe(false)
    })

    it('primera carga fallida: oculta, sin esqueleto colgado y sin tocar el flag', () => {
      const s = resolveMiTemploSlots(
        baseInput({ mi2026: { loaded: true, ok: false, count: 0 }, hadContent: { mi2026: true } }),
      )
      expect(s.mi2026).toBe('hidden')
      expect('mi2026' in s.records).toBe(false)
    })

    it('la entrada no mueve el lugar ni el flag de las demás cards', () => {
      const con = resolveMiTemploSlots(baseInput({ mi2026: { loaded: true, ok: true, count: 1 } }))
      const sin = resolveMiTemploSlots(baseInput())
      expect({ ...con, mi2026: null, records: null }).toEqual({
        ...sin,
        mi2026: null,
        records: null,
      })
      expect({ ...con.records, mi2026: null }).toEqual({ ...sin.records, mi2026: null })
    })
  })

  describe('El comienzo (fase 222.1)', () => {
    const pending = { loaded: false, ok: null, count: 0 }

    it('sin respuesta y la última vez hubo tarjeta: esqueleto', () => {
      const s = resolveMiTemploSlots(
        baseInput({ comienzo: pending, hadContent: { comienzo: true } }),
      )
      expect(s.comienzo).toBe('skeleton')
    })

    it('sin respuesta y la última vez no hubo tarjeta (o sin flag): oculta, sin esqueleto', () => {
      expect(
        resolveMiTemploSlots(baseInput({ comienzo: pending, hadContent: { comienzo: false } }))
          .comienzo,
      ).toBe('hidden')
      expect(resolveMiTemploSlots(baseInput({ comienzo: pending })).comienzo).toBe('hidden')
    })

    it('con tope vencido y sin respuesta: oculta aunque la última vez hubo tarjeta', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          deadlinePassed: true,
          comienzo: pending,
          hadContent: { comienzo: true },
        }),
      )
      expect(s.comienzo).toBe('hidden')
    })

    it('respondió bien con tarjeta (count 1): contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput({ comienzo: { loaded: true, ok: true, count: 1 } }))
      expect(s.comienzo).toBe('content')
      expect(s.records.comienzo).toBe(true)
    })

    it('respondió bien sin tarjeta (no elegible o cerrada): oculta y registra false', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          comienzo: { loaded: true, ok: true, count: 0 },
          hadContent: { comienzo: true },
        }),
      )
      expect(s.comienzo).toBe('hidden')
      expect(s.records.comienzo).toBe(false)
    })

    it('carga fallida: oculta, sin esqueleto colgado y sin tocar el flag (Pitfall 6)', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          comienzo: { loaded: true, ok: false, count: 0 },
          hadContent: { comienzo: true },
        }),
      )
      expect(s.comienzo).toBe('hidden')
      expect('comienzo' in s.records).toBe(false)
    })

    it('la tarjeta no mueve el lugar ni el flag de las demás cards', () => {
      const con = resolveMiTemploSlots(
        baseInput({ comienzo: { loaded: true, ok: true, count: 1 } }),
      )
      const sin = resolveMiTemploSlots(baseInput({ comienzo: pending }))
      for (const key of [
        'novedades',
        'encuentro',
        'checkIn',
        'sponsors',
        'evaluation',
        'paraVos',
      ] as const) {
        expect(con[key]).toBe(sin[key])
      }
      const recordsCon = { ...con.records }
      const recordsSin = { ...sin.records }
      delete recordsCon.comienzo
      delete recordsSin.comienzo
      expect(recordsCon).toEqual(recordsSin)
    })
  })

  describe('Próximo encuentro (fase 219)', () => {
    const pending = { loaded: false, ok: null, count: 0 }

    it('sin respuesta y la última vez hubo tarjeta: esqueleto', () => {
      const s = resolveMiTemploSlots(
        baseInput({ encuentro: pending, hadContent: { encuentro: true } }),
      )
      expect(s.encuentro).toBe('skeleton')
    })

    it('sin respuesta y la última vez no hubo tarjeta (o sin flag): oculta, sin esqueleto', () => {
      expect(
        resolveMiTemploSlots(baseInput({ encuentro: pending, hadContent: { encuentro: false } }))
          .encuentro,
      ).toBe('hidden')
      expect(resolveMiTemploSlots(baseInput({ encuentro: pending })).encuentro).toBe('hidden')
    })

    it('con tope vencido y sin respuesta: oculta aunque la última vez hubo tarjeta', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          deadlinePassed: true,
          encuentro: pending,
          hadContent: { encuentro: true },
        }),
      )
      expect(s.encuentro).toBe('hidden')
    })

    it('respondió con un encuentro: contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.encuentro).toBe('content')
      expect(s.records.encuentro).toBe(true)
    })

    it('respondió bien sin encuentros: oculta y registra false (el esqueleto no vuelve)', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          encuentro: { loaded: true, ok: true, count: 0 },
          hadContent: { encuentro: true },
        }),
      )
      expect(s.encuentro).toBe('hidden')
      expect(s.records.encuentro).toBe(false)
    })

    it('carga fallida: oculta, sin esqueleto colgado y sin tocar el flag (Pitfall 6)', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          encuentro: { loaded: true, ok: false, count: 0 },
          hadContent: { encuentro: true },
        }),
      )
      expect(s.encuentro).toBe('hidden')
      expect('encuentro' in s.records).toBe(false)
    })

    it('el encuentro no mueve el lugar de Novedades ni el de los demás', () => {
      const s = resolveMiTemploSlots(baseInput({ encuentro: pending }))
      expect(s.novedades).toBe('content')
      expect(s.sponsors).toBe('content')
      expect(s.checkIn).toBe('content')
    })
  })

  describe('Patrocinadores', () => {
    it('sin respuesta y con flag: esqueleto; sin flag: oculta', () => {
      const pending = { loaded: false, ok: null, count: 0 }
      expect(
        resolveMiTemploSlots(baseInput({ sponsors: pending, hadContent: { sponsors: true } }))
          .sponsors,
      ).toBe('skeleton')
      expect(resolveMiTemploSlots(baseInput({ sponsors: pending })).sponsors).toBe('hidden')
    })

    it('respondió con marcas: contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.sponsors).toBe('content')
      expect(s.records.sponsors).toBe(true)
    })

    it('error de sponsors no registra el flag', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          sponsors: { loaded: true, ok: false, count: 0 },
          hadContent: { sponsors: true },
        }),
      )
      expect(s.sponsors).toBe('hidden')
      expect(s.records.sponsors).toBeUndefined()
    })
  })

  describe('Registro del día (checkIn)', () => {
    it('con la card de hoy cargando no está resuelto: esqueleto si tuvo contenido', () => {
      const s = resolveMiTemploSlots(
        baseInput({ todayKind: 'cargando', hadContent: { checkIn: true } }),
      )
      expect(s.checkIn).toBe('skeleton')
    })

    it('con la card de hoy cargando y sin flag: oculto y no registra', () => {
      const s = resolveMiTemploSlots(baseInput({ todayKind: 'cargando' }))
      expect(s.checkIn).toBe('hidden')
      expect(s.records.checkIn).toBeUndefined()
    })

    it('check-ins sin responder: esqueleto si tuvo contenido', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          checkIn: { settled: false, ok: null, questions: 0 },
          hadContent: { checkIn: true },
        }),
      )
      expect(s.checkIn).toBe('skeleton')
    })

    it('con preguntas y plan: contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.checkIn).toBe('content')
      expect(s.records.checkIn).toBe(true)
    })

    it('sin-plan-nunca: oculto aunque haya preguntas, y registra false', () => {
      const s = resolveMiTemploSlots(
        baseInput({ todayKind: 'sin-plan-nunca', hadContent: { checkIn: true } }),
      )
      expect(s.checkIn).toBe('hidden')
      expect(s.records.checkIn).toBe(false)
    })

    it('sin preguntas (estado del día vacío): oculto', () => {
      const s = resolveMiTemploSlots(
        baseInput({ checkIn: { settled: true, ok: true, questions: 0 } }),
      )
      expect(s.checkIn).toBe('hidden')
    })

    it('error al pedir los check-ins no registra el flag', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          checkIn: { settled: true, ok: false, questions: 0 },
          hadContent: { checkIn: true },
        }),
      )
      expect(s.checkIn).toBe('hidden')
      expect(s.records.checkIn).toBeUndefined()
    })

    it('card de hoy neutral (falla o tope) no registra el flag aunque los check-ins estén bien', () => {
      const s = resolveMiTemploSlots(baseInput({ todayKind: 'neutral' }))
      expect(s.records.checkIn).toBeUndefined()
    })
  })

  describe('Sin «Tus sesiones» (fase 227, D-12)', () => {
    it('la salida no tiene la clave weekStrip ni la registra', () => {
      for (const todayKind of [
        'cargando',
        'neutral',
        'sin-plan-nunca',
        'presencial-turno',
      ] as const) {
        const s = resolveMiTemploSlots(baseInput({ todayKind }))
        expect('weekStrip' in s).toBe(false)
        expect('weekStrip' in s.records).toBe(false)
      }
    })

    it('una marca weekStrip guardada en el teléfono no reserva ningún lugar', () => {
      const s = resolveMiTemploSlots(
        baseInput({ hadContent: { weekStrip: true } as Record<string, boolean> }),
      )
      expect('weekStrip' in s).toBe(false)
    })

    it('la secuencia de esqueletos de carga es: Tu 2026, comienzo, encuentro, novedades, registro, patrocinadores, evaluación', () => {
      const pending = { loaded: false, ok: null, count: 0 }
      const s = resolveMiTemploSlots(
        baseInput({
          todayKind: 'cargando',
          mi2026: pending,
          comienzo: pending,
          camino: pending,
          encuentro: pending,
          novedades: pending,
          sponsors: pending,
          checkIn: { settled: false, ok: null, questions: 0 },
          stats: { loaded: false, ok: null, evaluationVisible: false },
          hadContent: {
            mi2026: true,
            comienzo: true,
            camino: true,
            encuentro: true,
            novedades: true,
            checkIn: true,
            sponsors: true,
            evaluation: true,
          },
        }),
      )
      const cardKeys = Object.keys(s).filter((k) => k !== 'records' && k !== 'paraVos')
      expect(cardKeys).toEqual([
        'mi2026',
        'comienzo',
        'camino',
        'novedades',
        'encuentro',
        'checkIn',
        'sponsors',
        'evaluation',
      ])
      for (const key of cardKeys) expect(s[key as keyof typeof s]).toBe('skeleton')
    })
  })

  describe('Tu camino (fase 228)', () => {
    it('sin respuesta + tuvo contenido la última vez: esqueleto; si no, oculta', () => {
      const pending = { loaded: false, ok: null, count: 0 }
      expect(
        resolveMiTemploSlots(baseInput({ camino: pending, hadContent: { camino: true } })).camino,
      ).toBe('skeleton')
      expect(resolveMiTemploSlots(baseInput({ camino: pending })).camino).toBe('hidden')
    })

    it('con tarjeta: contenido y registra true; sin tarjeta: oculta y registra false', () => {
      const con = resolveMiTemploSlots(baseInput({ camino: { loaded: true, ok: true, count: 1 } }))
      expect(con.camino).toBe('content')
      expect(con.records.camino).toBe(true)
      const sin = resolveMiTemploSlots(baseInput())
      expect(sin.camino).toBe('hidden')
      expect(sin.records.camino).toBe(false)
    })

    it('si la carga del camino falló: no se registra nada (un error no es "no hay tarjeta")', () => {
      const s = resolveMiTemploSlots(
        baseInput({ camino: { loaded: true, ok: false, count: 0 }, hadContent: { camino: true } }),
      )
      expect(s.camino).toBe('hidden')
      expect('camino' in s.records).toBe(false)
    })

    it('el tope vencido sin respuesta oculta el lugar', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          deadlinePassed: true,
          camino: { loaded: false, ok: null, count: 0 },
          hadContent: { camino: true },
        }),
      )
      expect(s.camino).toBe('hidden')
    })
  })

  describe('Evaluación', () => {
    it('stats sin responder: esqueleto si tuvo contenido, oculta si no', () => {
      const pending = { loaded: false, ok: null, evaluationVisible: false }
      expect(
        resolveMiTemploSlots(baseInput({ stats: pending, hadContent: { evaluation: true } }))
          .evaluation,
      ).toBe('skeleton')
      expect(resolveMiTemploSlots(baseInput({ stats: pending })).evaluation).toBe('hidden')
    })

    it('elegible o pendiente: contenido y registra true', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.evaluation).toBe('content')
      expect(s.records.evaluation).toBe(true)
    })

    it('stats OK sin evaluación visible: oculta y registra false', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          stats: { loaded: true, ok: true, evaluationVisible: false },
          hadContent: { evaluation: true },
        }),
      )
      expect(s.evaluation).toBe('hidden')
      expect(s.records.evaluation).toBe(false)
    })

    it('stats fallidas (D-16): no registra y no deja esqueleto colgado', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          stats: { loaded: true, ok: false, evaluationVisible: false },
          hadContent: { evaluation: true },
        }),
      )
      expect(s.evaluation).toBe('hidden')
      expect(s.records.evaluation).toBeUndefined()
    })
  })

  describe('Para vos', () => {
    it('Para vos sin tope y sin settled: esqueleto', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          paraVos: { tarjetasSettled: false, memberStateLoaded: true, hasProfile: true },
        }),
      )
      expect(s.paraVos).toBe('skeleton')
    })

    it('Para vos espera cada una de sus tres fuentes (tarjetas, estado del socio, perfil)', () => {
      const base = { tarjetasSettled: true, memberStateLoaded: true, hasProfile: true }
      expect(
        resolveMiTemploSlots(baseInput({ paraVos: { ...base, memberStateLoaded: false } })).paraVos,
      ).toBe('skeleton')
      expect(
        resolveMiTemploSlots(baseInput({ paraVos: { ...base, hasProfile: false } })).paraVos,
      ).toBe('skeleton')
    })

    it('Para vos settled: contenido (con y sin tope)', () => {
      expect(resolveMiTemploSlots(baseInput()).paraVos).toBe('content')
      expect(resolveMiTemploSlots(baseInput({ deadlinePassed: true })).paraVos).toBe('content')
    })

    it('Para vos con tope sin settled: contenido con lo que haya, nunca oculto', () => {
      const s = resolveMiTemploSlots(
        baseInput({
          deadlinePassed: true,
          paraVos: { tarjetasSettled: false, memberStateLoaded: false, hasProfile: false },
        }),
      )
      expect(s.paraVos).toBe('content')
    })
  })

  describe('Flags (D-03)', () => {
    it('records solo contiene booleanos y claves conocidas', () => {
      const s = resolveMiTemploSlots(baseInput())
      const known = [
        'mi2026',
        'comienzo',
        'camino',
        'novedades',
        'encuentro',
        'sponsors',
        'checkIn',
        'evaluation',
      ]
      for (const [key, value] of Object.entries(s.records)) {
        expect(known).toContain(key)
        expect(typeof value).toBe('boolean')
      }
    })

    it('todo resuelto y OK registra las ocho cards', () => {
      const s = resolveMiTemploSlots(baseInput())
      expect(s.records).toEqual({
        mi2026: false,
        comienzo: false,
        camino: false,
        novedades: true,
        encuentro: true,
        sponsors: true,
        checkIn: true,
        evaluation: true,
      })
    })
  })
})
