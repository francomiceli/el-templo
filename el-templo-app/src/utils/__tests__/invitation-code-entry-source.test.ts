import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Fase 224 (plan 13): no hay @vue/test-utils, así que se leen los .vue como texto.
// Fija el diálogo "Tengo un código de invitación" (D-12) y los dos lugares donde se ofrece.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

const DIALOG = read('../../components/InvitationCodeDialog.vue')
const MI_TEMPLO = read('../../modules/progression/pages/MiTemplo.vue')
const PLANES = read('../../modules/plan/pages/PlanesPage.vue')

describe('InvitationCodeDialog (lectura del .vue)', () => {
  it('usa el modelo puro y no tiene otra lógica de código', () => {
    expect(DIALOG).toContain('codeEntryState')
    expect(DIALOG).toContain('activationRouteFor')
    expect(DIALOG).toContain('router.push(activationRouteFor(code))')
  })

  it('tiene los textos exactos', () => {
    expect(DIALOG).toContain('Tengo un código de invitación')
    expect(DIALOG).toContain('label="Código de invitación"')
    expect(DIALOG).toContain(
      'hint="Lo ves en la imagen que te compartieron, por ejemplo FRAN-7K2Q"',
    )
    expect(DIALOG).toContain('label="Seguir"')
    expect(DIALOG).toContain('label="Cancelar"')
  })

  it('el campo pide mayúsculas y limita el largo', () => {
    expect(DIALOG).toContain('autocapitalize="characters"')
    expect(DIALOG).toContain(':maxlength="30"')
  })

  it('no dice "clase" ni usa azul', () => {
    expect(DIALOG.toLowerCase()).not.toContain('clase')
    expect(DIALOG).not.toMatch(/color="(blue|primary|info)"/)
  })
})

describe('Mi Templo y Planes ofrecen el código (lectura del .vue)', () => {
  it('Mi Templo importa el diálogo y el criterio, y el link va después de la card de hoy', () => {
    expect(MI_TEMPLO).toContain(
      "import InvitationCodeDialog from 'src/components/InvitationCodeDialog.vue'",
    )
    expect(MI_TEMPLO).toContain('showInvitationCodeEntry')
    const card = MI_TEMPLO.indexOf('<TodayCard')
    const link = MI_TEMPLO.indexOf('data-test="invitation-code-link"')
    expect(card).toBeGreaterThan(0)
    expect(link).toBeGreaterThan(card)
    expect(MI_TEMPLO).toContain('label="Tengo un código de invitación"')
  })

  it('el link de Mi Templo depende solo de todayCard.kind', () => {
    expect(MI_TEMPLO).toContain('v-if="showInvitationCodeEntry(todayCard.kind)"')
  })

  it('Planes lo ofrece solo con la suscripción cargada y sin membresía vigente', () => {
    expect(PLANES).toContain('InvitationCodeDialog')
    expect(PLANES).toContain(
      'v-if="userStore.subscriptionLoaded && !userStore.hasActiveSubscription"',
    )
    expect(PLANES).toContain('label="Tengo un código de invitación"')
  })

  it('Planes sigue con el enlace de vuelta a Oráculo antes del link nuevo', () => {
    const back = PLANES.indexOf('ORACULO_HOME_ROUTE_NAME }"')
    const link = PLANES.indexOf('data-test="invitation-code-link"')
    expect(back).toBeGreaterThan(0)
    expect(link).toBeGreaterThan(back)
  })
})
