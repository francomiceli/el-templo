import { describe, it, expect } from 'vitest'
import * as switches from 'src/utils/community-switches'
import {
  communityPhotoRow,
  communitySwitchNotice,
  communitySwitchRows,
  GENERAL_CAPTION,
  GENERAL_OFF_CAPTION,
  landingSwitchKey,
  MINOR_CAPTION,
  PHOTO_HIDDEN_CAPTION,
  type CommunitySwitchesInput,
} from 'src/utils/community-switches'
import type { MemberPhotoState } from 'src/types/community'

const todoPrendido: CommunitySwitchesInput = {
  general: true,
  attendees: true,
  olimpo: true,
  olimpoAllowed: true,
  allowed: true,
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

  it('menor de 18: UNA sola fila, apagada, deshabilitada y con su explicación (D-13)', () => {
    const rows = communitySwitchRows({
      general: false,
      attendees: false,
      olimpo: false,
      olimpoAllowed: false,
      allowed: false,
    })
    expect(rows).toEqual([
      {
        key: 'general',
        label: switches.GENERAL_LABEL,
        caption: 'La comunidad es para mayores de 18.',
        value: false,
        disabled: true,
      },
    ])
  })

  it('menor: aunque el servidor mande algo prendido, la fila sigue apagada y deshabilitada', () => {
    const rows = communitySwitchRows({ ...todoPrendido, allowed: false })
    expect(rows).toHaveLength(1)
    expect(rows?.[0]).toMatchObject({ value: false, disabled: true, caption: MINOR_CAPTION })
  })

  it('adulto con el general prendido: la leyenda de hoy y las dos partes con la suya', () => {
    const rows = communitySwitchRows(todoPrendido)
    expect(rows?.[0]?.caption).toBe(GENERAL_CAPTION)
    expect(rows?.[1]?.caption).toBe(switches.ATTENDEES_CAPTION)
    expect(rows?.[2]?.caption).toBe(switches.OLIMPO_CAPTION)
  })

  it('adulto con el general apagado: leyenda con la mayoría de edad, partes sin leyenda (Propuestos 5-7)', () => {
    const rows = communitySwitchRows({ ...todoPrendido, general: false })
    expect(rows?.[0]).toMatchObject({
      caption: GENERAL_OFF_CAPTION,
      value: false,
      disabled: false,
    })
    expect(GENERAL_OFF_CAPTION).toBe(
      'Si lo prendés, tus compañeros ven tu nombre de pila, la inicial de tu apellido, tu foto y tu Aura. Al prenderlo confirmás que sos mayor de 18.',
    )
    expect(rows?.[1]).toMatchObject({ value: false, disabled: true, caption: '' })
    expect(rows?.[2]).toMatchObject({ value: false, disabled: true, caption: '' })
  })

  it('API vieja sin `allowed`: se comporta como hoy para un adulto, no inventa el menor', () => {
    const rows = communitySwitchRows({ ...todoPrendido, allowed: undefined })
    expect(rows?.map((r) => r.key)).toEqual(['general', 'attendees', 'olimpo'])
    expect(rows?.[0]?.disabled).toBe(false)
  })

  it('el adulto ve el texto normal del Olimpo, no el del menor', () => {
    const rows = communitySwitchRows(todoPrendido)
    expect(rows?.[2]?.caption).toBe(switches.OLIMPO_CAPTION)
    expect(rows?.[2]?.caption).not.toBe(MINOR_CAPTION)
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
    expect(switches.ATTENDEES_LABEL).toBe('Aparecer en Reservas y encuentros')
    expect(switches.OLIMPO_LABEL).toBe('Aparecer en el Olimpo')
    expect(MINOR_CAPTION).toBe('La comunidad es para mayores de 18.')
  })

  it('ningún texto exportado dice "ranking"', () => {
    const textos = Object.values(switches).flatMap((v) => (typeof v === 'string' ? [v] : []))
    expect(textos.length).toBeGreaterThanOrEqual(20)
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

const fichaCompartida: MemberPhotoState = {
  url: 'https://x/f.jpg',
  status: 'aprobada',
  pendingUrl: null,
  rejectionReason: null,
  source: 'ficha',
  shared: true,
}

describe('communityPhotoRow', () => {
  const base = { general: true, allowed: true, profilePhotoAura: 5 }

  it('foto de ficha que ven los compañeros: "Tu foto en la comunidad" con Cambiar y Quitar', () => {
    expect(communityPhotoRow({ ...base, photo: fichaCompartida })).toEqual({
      kind: 'ficha',
      value: 'Tu foto en la comunidad',
      caption: 'Es la de tu ficha. La cargó el equipo.',
    })
  })

  it('foto de ficha NO compartida (sin responder o "No acepto", D-17): la fila sin foto, aunque esté aprobada', () => {
    expect(communityPhotoRow({ ...base, photo: { ...fichaCompartida, shared: false } })).toEqual({
      kind: 'propia',
      value: 'Subí tu foto',
      caption: 'La primera foto aprobada suma 5 de Aura.',
      tone: 'terra',
    })
    // Sin `shared` (API vieja) tampoco se presenta como compartida.
    expect(
      communityPhotoRow({ ...base, photo: { ...fichaCompartida, shared: undefined } }).kind,
    ).toBe('propia')
  })

  it('foto de ficha compartida pero con el general apagado: sigue con Cambiar/Quitar y avisa que no la ven', () => {
    for (const hidden of [{ general: false }, { allowed: false }]) {
      expect(communityPhotoRow({ ...base, ...hidden, photo: fichaCompartida })).toEqual({
        kind: 'ficha',
        value: 'Tu foto en la comunidad',
        caption: PHOTO_HIDDEN_CAPTION,
      })
    }
  })

  it('foto propia aprobada con el general prendido: aparece en las listas', () => {
    const photo: MemberPhotoState = { ...fichaCompartida, source: 'propia' }
    expect(communityPhotoRow({ ...base, photo })).toEqual({
      kind: 'propia',
      value: 'Aprobada',
      caption: 'Aparece en las listas de la clase.',
      tone: 'ink',
    })
  })

  it('foto propia aprobada de quien no aparece (general apagado o menor): nadie la ve (Propuesto 8)', () => {
    const photo: MemberPhotoState = { ...fichaCompartida, source: 'propia' }
    for (const hidden of [{ general: false }, { allowed: false }]) {
      expect(communityPhotoRow({ ...base, ...hidden, photo })).toMatchObject({
        kind: 'propia',
        value: 'Aprobada',
        caption: 'Tus compañeros no la ven mientras no aparezcas en la comunidad.',
      })
    }
  })

  it('foto sin source (API vieja) aprobada: la fila propia de hoy', () => {
    const photo: MemberPhotoState = { ...fichaCompartida, source: undefined, shared: undefined }
    expect(communityPhotoRow({ ...base, photo })).toMatchObject({
      kind: 'propia',
      value: 'Aprobada',
    })
  })

  it('pendiente gana a la ficha: "En revisión"', () => {
    const photo: MemberPhotoState = {
      ...fichaCompartida,
      status: 'pendiente',
      pendingUrl: 'https://x/p.jpg',
    }
    expect(communityPhotoRow({ ...base, photo })).toMatchObject({
      kind: 'propia',
      value: 'En revisión',
      caption: 'La ven tus compañeros cuando la aprobemos.',
    })
  })

  it('rechazada: motivo si lo hay; sin foto: "Subí tu foto" con el Aura de la primera foto', () => {
    const rechazada: MemberPhotoState = {
      url: null,
      status: 'rechazada',
      pendingUrl: null,
      rejectionReason: 'sin_cara',
    }
    const row = communityPhotoRow({ ...base, photo: rechazada })
    expect(row).toMatchObject({ kind: 'propia', value: 'No fue aprobada', tone: 'neg' })
    expect(row.caption).toMatch(/^Motivo: .+\. Podés subir otra\.$/)
    expect(
      communityPhotoRow({ ...base, photo: { ...rechazada, rejectionReason: 'otro' } }).caption,
    ).toBe('Podés subir otra.')
    expect(communityPhotoRow({ ...base, photo: null })).toMatchObject({
      value: 'Subí tu foto',
      caption: 'La primera foto aprobada suma 5 de Aura.',
      tone: 'terra',
    })
    expect(communityPhotoRow({ ...base, photo: undefined }).value).toBe('Subí tu foto')
  })
})
