import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Sketch 047 (3.6): el contador de Aura de Mi Templo late al anotarse a un encuentro. Se lee el .vue como
// texto (no hay @vue/test-utils). Ver también `useAuraCelebration.test.ts` (bump) y `useAuraBump.test.ts`.

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')
}

function stripCodeComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

const HEADER = stripCodeComments(read('../MiTemploHeader.vue'))
const PAGE = stripCodeComments(read('../../modules/progression/pages/MiTemplo.vue'))
const COMPOSABLE = stripCodeComments(read('../../composables/useAuraCelebration.ts'))
const ACTIONS = stripCodeComments(read('../../composables/useEncuentroActions.ts'))

describe('El contador de Aura de Mi Templo al anotarse (lectura del código)', () => {
  it('el encabezado expone bumpAura y lo reenvía a celebration.bump con el total del perfil', () => {
    expect(HEADER).toContain('defineExpose({ bumpAura })')
    expect(HEADER).toContain('celebration.bump(auraValue.value, amount)')
    // Sin Aura prendida (contador oculto) no hace nada.
    expect(HEADER).toMatch(
      /function bumpAura\(amount: number\): void \{\s*if \(auraValue\.value === null\) return/,
    )
  })

  it('el encabezado atiende el pedido de la página y lo deja en null (un solo uso)', () => {
    expect(HEADER).toContain('useAuraBumpRequest()')
    expect(HEADER).toMatch(
      /watch\(bumpRequest, \(pending\) => \{[\s\S]*bumpRequest\.value = null[\s\S]*bumpAura\(pending\.amount\)/,
    )
  })

  it('Mi Templo pide el latido solo si attend salió bien y el encuentro dejó Aura ganada', () => {
    const at = PAGE.indexOf('async function onAttendEncuentro')
    expect(at).toBeGreaterThanOrEqual(0)
    const fn = PAGE.slice(at, PAGE.indexOf('\n}\n', at))
    expect(fn).toContain("if (outcome !== 'ok') return")
    expect(fn).toContain('viewer.auraEarned')
    expect(fn).toContain('if (earned > 0) requestAuraBump(earned)')
    expect(PAGE).toMatch(/import \{ requestAuraBump \} from 'src\/composables\/useAuraBump'/)
  })

  it('bump reusa startCount, espera CELEBRATION_COUNT_DELAY_MS y no abre la tarjeta ni manda el ack', () => {
    const at = COMPOSABLE.indexOf('function bump(')
    expect(at).toBeGreaterThanOrEqual(0)
    const fn = COMPOSABLE.slice(at, COMPOSABLE.indexOf('\n  }\n', at))
    expect(fn).toContain('startCount(')
    expect(fn).toContain('CELEBRATION_COUNT_DELAY_MS')
    expect(fn).not.toContain('show(')
    expect(fn).not.toContain('deps.ack')
    expect(fn).toContain('card.value !== null')
    expect(fn).toContain('!deps.canShow()')
  })

  it('el servidor no se toca: la celebración sigue excluyendo "encuentro"', () => {
    const server = read('../../../../el-templo-api/src/modules/aura/celebration-service.ts')
    expect(server).toMatch(/CELEBRATION_EXCLUDED_SOURCES[\s\S]*['"]encuentro['"]/)
  })

  it('la baja no lleva animación pero vuelve a pedir el perfil si se retiró Aura (el total queda bien al volver)', () => {
    const at = ACTIONS.indexOf('async function leave(')
    expect(at).toBeGreaterThanOrEqual(0)
    const fn = ACTIONS.slice(at, ACTIONS.indexOf('\n  }\n', at))
    expect(fn).toContain('if (result.auraRemoved > 0) void userStore.refreshProfile()')
    expect(fn).not.toContain('bump')
  })
})
