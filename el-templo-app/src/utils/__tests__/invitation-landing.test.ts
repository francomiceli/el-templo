import { describe, it, expect } from 'vitest'
import {
  invitationLandingView,
  invitationPlace,
  type LandingState,
} from 'src/utils/invitation-landing'

// Fase 224 (plan 11): textos y botones de cada estado de la página de llegada.

const WEB = { native: false }
const APP = { native: true }

function ok(
  name: string,
  branchLabel: string | null,
  accesses: number | null,
): Extract<LandingState, { status: 'ok' }> {
  return { status: 'ok', inviterFirstName: name, branchLabel, accesses }
}

function allText(state: LandingState, native: boolean): string[] {
  const v = invitationLandingView(state, { native })
  return [v.headline, v.detail, v.note]
}

describe('invitationPlace', () => {
  it('sin sede es "El Templo"', () => {
    expect(invitationPlace(null)).toBe('El Templo')
    expect(invitationPlace('  ')).toBe('El Templo')
  })
  it('con la calle de la sede es "El Templo de <calle>"', () => {
    expect(invitationPlace('Mario Bravo')).toBe('El Templo de Mario Bravo')
  })
  it('si la sede ya empieza con "El Templo" va tal cual', () => {
    expect(invitationPlace('El Templo Park')).toBe('El Templo Park')
  })
})

describe('invitationLandingView', () => {
  it('ok con nombre, sede y accesos en el navegador', () => {
    expect(invitationLandingView(ok('Franco', 'Mario Bravo', 3), WEB)).toEqual({
      headline: 'Franco te invita a entrenar en El Templo de Mario Bravo.',
      detail: 'Tenés 3 sesiones gratis para probar.',
      note: 'Creá tu cuenta acá, en el navegador, y activá tu invitación. Si ya tenés cuenta en El Templo, ingresá con ella.',
      showButtons: true,
      keepCode: true,
    })
  })

  it('ok con sede que ya empieza con "El Templo" no repite el nombre', () => {
    expect(invitationLandingView(ok('Franco', 'El Templo Park', 3), WEB).headline).toBe(
      'Franco te invita a entrenar en El Templo Park.',
    )
  })

  it('ok sin sede dice "El Templo" a secas', () => {
    expect(invitationLandingView(ok('Franco', null, 3), WEB).headline).toBe(
      'Franco te invita a entrenar en El Templo.',
    )
  })

  it('ok con 1 acceso va en singular', () => {
    expect(invitationLandingView(ok('Franco', null, 1), WEB).detail).toBe(
      'Tenés 1 sesión gratis para probar.',
    )
  })

  it('ok sin número de accesos no inventa uno', () => {
    expect(invitationLandingView(ok('Franco', null, null), WEB).detail).toBe(
      'Tenés sesiones gratis para probar.',
    )
  })

  it('ok con nombre vacío usa el titular en plural', () => {
    const v = invitationLandingView(ok('  ', 'Mario Bravo', 2), WEB)
    expect(v.headline).toBe('Te invitaron a entrenar en El Templo de Mario Bravo.')
    expect(v.detail).toBe('Tenés 2 sesiones gratis para probar.')
    expect(v.keepCode).toBe(true)
  })

  it('en la app el texto dice "en la app"', () => {
    expect(invitationLandingView(ok('Franco', null, 3), APP).note).toBe(
      'Creá tu cuenta acá, en la app, y activá tu invitación. Si ya tenés cuenta en El Templo, ingresá con ella.',
    )
  })

  it('unavailable no promete nada gratis ni dice "no disponible"', () => {
    const state: LandingState = {
      status: 'unavailable',
      inviterFirstName: 'Franco',
      branchLabel: 'Mario Bravo',
    }
    const v = invitationLandingView(state, WEB)
    expect(v).toEqual({
      headline: 'Franco te invitó a entrenar en El Templo de Mario Bravo.',
      detail: 'Podés conocer El Templo igual.',
      note: 'Creá tu cuenta acá, en el navegador, y te mostramos cómo empezar. Si ya tenés cuenta en El Templo, ingresá con ella.',
      showButtons: true,
      keepCode: true,
    })
    for (const native of [false, true]) {
      for (const text of allText(state, native)) {
        expect(text.toLowerCase()).not.toContain('gratis')
        expect(text.toLowerCase()).not.toContain('no disponible')
      }
    }
  })

  it('unavailable con nombre vacío usa el titular en plural', () => {
    const v = invitationLandingView(
      { status: 'unavailable', inviterFirstName: '', branchLabel: null },
      APP,
    )
    expect(v.headline).toBe('Te invitaron a entrenar en El Templo.')
    expect(v.note).toContain('en la app')
  })

  it('not_found e invalid avisan el código y no guardan nada', () => {
    const expected = {
      headline: 'No encontramos ese código.',
      detail: '',
      note: 'Revisá que esté bien escrito o pedile a quien te invitó que te mande el link de nuevo.',
      showButtons: true,
      keepCode: false,
    }
    expect(invitationLandingView({ status: 'not_found' }, WEB)).toEqual(expected)
    expect(invitationLandingView({ status: 'invalid' }, APP)).toEqual(expected)
  })

  it('error: textos genéricos sin número y con el código guardado', () => {
    const v = invitationLandingView({ status: 'error' }, WEB)
    expect(v).toEqual({
      headline: 'Te invitaron a entrenar en El Templo.',
      detail: 'Tenés sesiones gratis para probar.',
      note: 'Creá tu cuenta acá, en el navegador, y activá tu invitación. Si ya tenés cuenta en El Templo, ingresá con ella.',
      showButtons: true,
      keepCode: true,
    })
    expect(`${v.headline}${v.detail}${v.note}`).not.toMatch(/\d/)
  })

  it('loading no muestra nada ni botones', () => {
    expect(invitationLandingView({ status: 'loading' }, WEB)).toEqual({
      headline: '',
      detail: '',
      note: '',
      showButtons: false,
      keepCode: false,
    })
  })

  it('ningún texto de ningún estado dice "clase", "Centro" ni "Sur"', () => {
    const states: LandingState[] = [
      { status: 'loading' },
      { status: 'invalid' },
      { status: 'error' },
      { status: 'not_found' },
      { status: 'unavailable', inviterFirstName: 'Ana', branchLabel: 'Mario Bravo' },
      ok('Ana', 'Mario Bravo', 3),
      ok('', null, null),
    ]
    for (const state of states) {
      for (const native of [false, true]) {
        for (const text of allText(state, native)) {
          expect(text).not.toMatch(/clase|centro|\bsur\b/i)
        }
      }
    }
  })
})
