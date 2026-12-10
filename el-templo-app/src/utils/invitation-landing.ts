import type { PublicInvitation } from 'src/utils/invitation-public-api'

// Fase 224 (plan 11, D-01, D-02, D-03, D-11): modelo puro de la página de llegada `/invitacion/:code`.
// Pasa de un estado (lo que respondió la API pública, o 'loading' / 'invalid' / 'error') a los textos
// y botones. Sin Vue ni Capacitor: el dato de la plataforma entra por parámetro.
//
// Los textos son supuestos a confirmar por Franco en la UAT. El número de sesiones sale siempre del
// servidor (configuración de Invitaciones), nunca se fija acá. En el estado sin cupo la página no
// promete nada gratis: es anónima y no sabe si el visitante es un ex alumno; la oferta concreta vive
// en "Activar invitación" (plan 12), donde se decide la elegibilidad.

export type LandingState =
  | { status: 'loading' }
  | { status: 'invalid' }
  | { status: 'error' }
  | PublicInvitation

export interface LandingView {
  headline: string
  detail: string
  note: string
  showButtons: boolean
  /** true: los botones llevan el código y el pendiente se guarda. */
  keepCode: boolean
}

const BRAND = 'El Templo'

/** Nombre del lugar: sin sede es "El Templo"; si la sede ya empieza con "El Templo" va tal cual. */
export function invitationPlace(branchLabel: string | null): string {
  const label = branchLabel?.trim()
  if (!label) return BRAND
  if (label.startsWith(BRAND)) return label
  return `${BRAND} de ${label}`
}

function accessesDetail(accesses: number | null): string {
  if (accesses === null) return 'Tenés sesiones gratis para probar.'
  if (accesses === 1) return 'Tenés 1 sesión gratis para probar.'
  return `Tenés ${accesses} sesiones gratis para probar.`
}

const HAVE_ACCOUNT = 'Si ya tenés cuenta en El Templo, ingresá con ella.'

function activateNote(where: string): string {
  return `Creá tu cuenta acá, ${where}, y activá tu invitación. ${HAVE_ACCOUNT}`
}

function inviterHeadline(
  firstName: string,
  verb: 'te invita' | 'te invitó',
  place: string,
): string {
  const name = firstName.trim()
  return name ? `${name} ${verb} a entrenar en ${place}.` : `Te invitaron a entrenar en ${place}.`
}

export function invitationLandingView(state: LandingState, opts: { native: boolean }): LandingView {
  const where = opts.native ? 'en la app' : 'en el navegador'

  switch (state.status) {
    case 'loading':
      return { headline: '', detail: '', note: '', showButtons: false, keepCode: false }
    case 'invalid':
    case 'not_found':
      return {
        headline: 'No encontramos ese código.',
        detail: '',
        note: 'Revisá que esté bien escrito o pedile a quien te invitó que te mande el link de nuevo.',
        showButtons: true,
        keepCode: false,
      }
    case 'error':
      return {
        headline: `Te invitaron a entrenar en ${BRAND}.`,
        detail: accessesDetail(null),
        note: activateNote(where),
        showButtons: true,
        keepCode: true,
      }
    case 'unavailable':
      return {
        headline: inviterHeadline(
          state.inviterFirstName,
          'te invitó',
          invitationPlace(state.branchLabel),
        ),
        detail: 'Podés conocer El Templo igual.',
        note: `Creá tu cuenta acá, ${where}, y te mostramos cómo empezar. ${HAVE_ACCOUNT}`,
        showButtons: true,
        keepCode: true,
      }
    case 'ok':
      return {
        headline: inviterHeadline(
          state.inviterFirstName,
          'te invita',
          invitationPlace(state.branchLabel),
        ),
        detail: accessesDetail(state.accesses),
        note: activateNote(where),
        showButtons: true,
        keepCode: true,
      }
  }
}
