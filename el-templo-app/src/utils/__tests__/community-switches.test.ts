import { describe, it, expect } from 'vitest'
import * as switches from 'src/utils/community-switches'
import {
  communitySwitchNotice,
  communitySwitchRows,
  landingSwitchKey,
  OLIMPO_MINOR_CAPTION,
  type CommunitySwitchesInput,
} from 'src/utils/community-switches'

const todoPrendido: CommunitySwitchesInput = {
  general: true,
  attendees: true,
  olimpo: true,
  olimpoAllowed: true,
}

describe('communitySwitchRows', () => {
  it('devuelve null si la API vieja no manda algún campo', () => {
    expect(communitySwitchRows({ ...todoPrendido, general: undefined })).toBeNull()
    expect(communitySwitchRows({ ...todoPrendido, attendees: undefined })).toBeNull()
    expect(communitySwitchRows({ ...todoPrendido, olimpo: undefined })).toBeNull()
    expect(communitySwitchRows({ ...todoPrendido, olimpoAllowed: undefined })).toBeNull()
    expect(communitySwitchRows({})).toBeNull()
  })

  it('adulto con todo prendido: tres filas en orden, prendidas y habilitadas', () => {
    const rows = communitySwitchRows(todoPrendido)
    expect(rows?.map((r) => r.key)).toEqual(['general', 'attendees', 'olimpo'])
    expect(rows?.map((r) => r.value)).toEqual([true, true, true])
    expect(rows?.map((r) => r.disabled)).toEqual([false, false, false])
  })

  it('con el general apagado, las dos partes se ven apagadas y deshabilitadas (D-02)', () => {
    const rows = communitySwitchRows({ ...todoPrendido, general: false })
    expect(rows?.[0]).toMatchObject({ key: 'general', value: false, disabled: false })
    expect(rows?.[1]).toMatchObject({ key: 'attendees', value: false, disabled: true })
    expect(rows?.[2]).toMatchObject({ key: 'olimpo', value: false, disabled: true })
  })

  it('con el general prendido y el Olimpo apagado, cada parte conserva su estado', () => {
    const rows = communitySwitchRows({ ...todoPrendido, olimpo: false })
    expect(rows?.[1]).toMatchObject({ value: true, disabled: false })
    expect(rows?.[2]).toMatchObject({ value: false, disabled: false })
  })

  it('con el general prendido y quiénes van apagado, el Olimpo sigue habilitado', () => {
    const rows = communitySwitchRows({ ...todoPrendido, attendees: false })
    expect(rows?.[1]).toMatchObject({ value: false, disabled: false })
    expect(rows?.[2]).toMatchObject({ value: true, disabled: false })
  })

  it('menor de 18: el Olimpo sale apagado, deshabilitado y con el texto propio', () => {
    const rows = communitySwitchRows({ ...todoPrendido, olimpoAllowed: false })
    expect(rows?.[2]).toMatchObject({
      key: 'olimpo',
      value: false,
      disabled: true,
      caption: OLIMPO_MINOR_CAPTION,
    })
    expect(rows?.[1]).toMatchObject({ value: true, disabled: false })
  })

  it('menor con el general apagado: sigue con el texto del menor', () => {
    const rows = communitySwitchRows({ ...todoPrendido, general: false, olimpoAllowed: false })
    expect(rows?.[2]).toMatchObject({ disabled: true, caption: OLIMPO_MINOR_CAPTION })
  })

  it('el adulto ve el texto normal del Olimpo, no el del menor', () => {
    const rows = communitySwitchRows(todoPrendido)
    expect(rows?.[2]?.caption).toBe(switches.OLIMPO_CAPTION)
    expect(rows?.[2]?.caption).not.toBe(OLIMPO_MINOR_CAPTION)
  })
})

describe('communitySwitchNotice', () => {
  it('avisos de cada interruptor', () => {
    expect(communitySwitchNotice('general', true)).toBe('Listo, tus compañeros ya te ven.')
    expect(communitySwitchNotice('general', false)).toBe('Listo, ya no aparecés en ninguna lista.')
    expect(communitySwitchNotice('attendees', true)).toBe('Listo, ya aparecés en quiénes van.')
    expect(communitySwitchNotice('attendees', false)).toBe('Listo, ya no aparecés en quiénes van.')
    expect(communitySwitchNotice('olimpo', true)).toBe('Listo, ya aparecés en el Olimpo.')
    expect(communitySwitchNotice('olimpo', false)).toBe('Listo, ya no aparecés en el Olimpo.')
  })
})

describe('landingSwitchKey', () => {
  it('lleva a quiénes van si el general está prendido, y al general si está apagado', () => {
    expect(landingSwitchKey(true)).toBe('attendees')
    expect(landingSwitchKey(false)).toBe('general')
  })
})

describe('textos', () => {
  it('textos exactos de la decisión 12', () => {
    expect(switches.COMMUNITY_SECTION_TITLE).toBe('Ágora')
    expect(switches.GENERAL_LABEL).toBe('Mostrarme a mis compañeros')
    expect(switches.ATTENDEES_LABEL).toBe('Aparecer en quiénes van')
    expect(switches.OLIMPO_LABEL).toBe('Aparecer en el Olimpo')
    expect(OLIMPO_MINOR_CAPTION).toBe('El Olimpo es para mayores de 18.')
  })

  it('ningún texto exportado dice "ranking"', () => {
    const textos = Object.values(switches).flatMap((v) => (typeof v === 'string' ? [v] : []))
    expect(textos.length).toBeGreaterThanOrEqual(8)
    for (const t of textos) expect(t.toLowerCase()).not.toContain('ranking')
    for (const key of ['general', 'attendees', 'olimpo'] as const) {
      for (const next of [true, false]) {
        expect(communitySwitchNotice(key, next).toLowerCase()).not.toContain('ranking')
      }
    }
  })

  it('el texto del Olimpo avisa que si lo apaga tampoco lo ve (D-03)', () => {
    expect(switches.OLIMPO_CAPTION).toContain('vos tampoco la ves')
  })
})
