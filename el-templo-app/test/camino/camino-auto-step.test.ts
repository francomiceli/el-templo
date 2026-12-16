import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  CAMINO_AUTO_STEP_ALLOWED_ROUTES,
  CAMINO_AUTO_STEP_MAX_WAIT_MS,
  CAMINO_AUTO_STEP_BLOCKED_ROUTES,
  resolveCaminoAutoStepRoute,
} from 'src/modules/camino/auto-step'

// Fase 228, plan 20 (P-12, T-11, A11, F9, F10): el salto solo de los ping pongs II a VII. Es lo único de la
// fase que interrumpe al alumno sin que toque nada: la decisión es pura y se prueba con una tabla. Ante la
// duda sobre una ruta, NO salta (solo salta desde Mi Templo).

const MI_TEMPLO = 'mi-templo'

function decide(
  prompt: { kind: string; step?: unknown } | null,
  currentRouteName: string | null,
  alreadyHandled?: boolean,
  waitedMs: number | null | undefined = 100,
) {
  return resolveCaminoAutoStepRoute({ prompt, currentRouteName, alreadyHandled, waitedMs })
}

describe('resolveCaminoAutoStepRoute: el caso que salta', () => {
  it.each([2, 3, 4, 5, 6, 7])('paso %i desde Mi Templo abre ese ping pong', (step) => {
    expect(decide({ kind: 'camino_step', step }, MI_TEMPLO)).toEqual({
      name: 'camino-ping-pong',
      params: { step: String(step) },
    })
  })

  it('alreadyHandled en false explícito también salta', () => {
    expect(decide({ kind: 'camino_step', step: 3 }, MI_TEMPLO, false)).toEqual({
      name: 'camino-ping-pong',
      params: { step: '3' },
    })
  })
})

describe('resolveCaminoAutoStepRoute: una sola vez (P-12)', () => {
  it('si ya se atendió en esta apertura, no vuelve a saltar', () => {
    expect(decide({ kind: 'camino_step', step: 3 }, MI_TEMPLO, true)).toBeNull()
  })
})

describe('resolveCaminoAutoStepRoute: si la cola tarda, no salta (F10)', () => {
  const P = { kind: 'camino_step', step: 3 }
  it.each([0, 1, 4999, CAMINO_AUTO_STEP_MAX_WAIT_MS])('con %i ms de espera salta', (ms) => {
    expect(decide(P, MI_TEMPLO, false, ms)).not.toBeNull()
  })
  it.each([CAMINO_AUTO_STEP_MAX_WAIT_MS + 1, 9500, 60000, Number.POSITIVE_INFINITY])(
    'con %i ms de espera no salta',
    (ms) => {
      expect(decide(P, MI_TEMPLO, false, ms)).toBeNull()
    },
  )
  it('sin dato de cuánto tardó (null, undefined, NaN o negativo) no salta', () => {
    expect(decide(P, MI_TEMPLO, false, null)).toBeNull()
    expect(
      resolveCaminoAutoStepRoute({ prompt: P, currentRouteName: MI_TEMPLO, alreadyHandled: false }),
    ).toBeNull()
    expect(decide(P, MI_TEMPLO, false, Number.NaN)).toBeNull()
    expect(decide(P, MI_TEMPLO, false, -1)).toBeNull()
  })
  it('el tope es de unos pocos segundos', () => {
    expect(CAMINO_AUTO_STEP_MAX_WAIT_MS).toBeGreaterThan(0)
    expect(CAMINO_AUTO_STEP_MAX_WAIT_MS).toBeLessThanOrEqual(10000)
  })
})

describe('resolveCaminoAutoStepRoute: rutas donde el alumno está haciendo algo (A11)', () => {
  const BLOCKED_NAMES = [
    // El propio reproductor, el splash y la ruta de desarrollo
    'camino-splash',
    'camino-ping-pong',
    'camino-dev',
    // Leer El método (A11)
    'metodo-capitulo',
    // El cuestionario viejo
    'onboarding',
    // Login, registro, canje y activar
    'login',
    'register',
    'forgot-password',
    'magic-link',
    'invitacion',
    'activar-invitacion',
    // Reserva, check-in y pago en curso
    'reservas',
    'check-in',
    'planes',
    'contacto-ventas',
    'volver',
    // Compartir y resúmenes
    'compartir',
    'mi-2026',
    'mis-hazanas',
    // Entrenar en curso
    'day-player',
    'stretch-player',
    'free-block-player',
    'session-summary',
    'goalPlan-session',
    'desafio-barra-timer',
    // Otras
    'profile',
    'change-password',
    'notifications',
    'encuentro',
    'guia',
    'training',
  ]

  it.each(BLOCKED_NAMES)('en %s no salta', (name) => {
    expect(decide({ kind: 'camino_step', step: 3 }, name)).toBeNull()
  })

  it('la ruta del layout y el home (que redirige) no son Mi Templo: no salta', () => {
    expect(decide({ kind: 'camino_step', step: 3 }, 'home')).toBeNull()
    expect(decide({ kind: 'camino_step', step: 3 }, 'layout')).toBeNull()
  })

  it('una ruta desconocida o sin nombre NO salta (ante la duda, no)', () => {
    expect(decide({ kind: 'camino_step', step: 3 }, 'ruta-que-no-existe')).toBeNull()
    expect(decide({ kind: 'camino_step', step: 3 }, '')).toBeNull()
    expect(decide({ kind: 'camino_step', step: 3 }, null)).toBeNull()
  })

  it('la lista de rutas bloqueadas trae como mínimo lo que pidió el plan', () => {
    for (const name of [
      'camino-splash',
      'camino-ping-pong',
      'metodo-capitulo',
      'onboarding',
      'login',
      'register',
      'magic-link',
      'compartir',
      'reservas',
      'planes',
    ]) {
      expect(CAMINO_AUTO_STEP_BLOCKED_ROUTES as readonly string[]).toContain(name)
    }
  })

  it('toda ruta de la tabla de arriba está en la lista pública de bloqueadas', () => {
    for (const name of BLOCKED_NAMES) {
      expect(CAMINO_AUTO_STEP_BLOCKED_ROUTES as readonly string[]).toContain(name)
    }
  })

  it('ninguna ruta puede estar a la vez permitida y bloqueada', () => {
    for (const name of CAMINO_AUTO_STEP_ALLOWED_ROUTES) {
      expect(CAMINO_AUTO_STEP_BLOCKED_ROUTES as readonly string[]).not.toContain(name)
    }
  })

  it('solo Mi Templo está permitida', () => {
    expect([...CAMINO_AUTO_STEP_ALLOWED_ROUTES]).toEqual(['mi-templo'])
  })
})

describe('resolveCaminoAutoStepRoute: lo que llega del servidor con forma rara (F9)', () => {
  it.each([
    ['step 1 (el splash no se abre por la cola)', { kind: 'camino_step', step: 1 }],
    ['step 0', { kind: 'camino_step', step: 0 }],
    ['step 8', { kind: 'camino_step', step: 8 }],
    ['step negativo', { kind: 'camino_step', step: -3 }],
    ['step decimal', { kind: 'camino_step', step: 2.5 }],
    ['step como texto', { kind: 'camino_step', step: '3' }],
    ['step NaN', { kind: 'camino_step', step: Number.NaN }],
    ['step Infinity', { kind: 'camino_step', step: Number.POSITIVE_INFINITY }],
    ['step null', { kind: 'camino_step', step: null }],
    ['step objeto', { kind: 'camino_step', step: { n: 3 } }],
    ['step booleano', { kind: 'camino_step', step: true }],
    ['sin step', { kind: 'camino_step' }],
  ])('%s: no salta', (_label, prompt) => {
    expect(decide(prompt, MI_TEMPLO)).toBeNull()
  })

  it('otro kind, aunque traiga un step válido, no salta', () => {
    expect(decide({ kind: 'aviso', step: 3 }, MI_TEMPLO)).toBeNull()
    expect(decide({ kind: 'share_piece', step: 3 }, MI_TEMPLO)).toBeNull()
    expect(decide({ kind: 'algo_nuevo', step: 3 }, MI_TEMPLO)).toBeNull()
    expect(decide({ kind: 'CAMINO_STEP', step: 3 }, MI_TEMPLO)).toBeNull()
    expect(decide({ kind: '', step: 3 }, MI_TEMPLO)).toBeNull()
  })

  it('sin prompt no salta', () => {
    expect(decide(null, MI_TEMPLO)).toBeNull()
  })

  it('un prompt que no es objeto no rompe', () => {
    expect(
      resolveCaminoAutoStepRoute({
        prompt: 'camino_step' as unknown as { kind: string },
        currentRouteName: MI_TEMPLO,
      }),
    ).toBeNull()
    expect(
      resolveCaminoAutoStepRoute({
        prompt: undefined as unknown as null,
        currentRouteName: MI_TEMPLO,
      }),
    ).toBeNull()
  })
})

// El layout no se puede montar en un test (no hay @vue/test-utils): se lee como texto, igual que
// `main-layout-source.test.ts`. Lo que fija: el salto pasa por la función pura, una sola vez por apertura, sin
// medir layout, con la falla de la navegación atrapada y sin tocar el prompt.

const LAYOUT = readFileSync(
  fileURLToPath(new URL('../../src/layouts/MainLayout.vue', import.meta.url)),
  'utf8',
)

function stripLineAndBlockComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1')
}

const LAYOUT_SCRIPT = stripLineAndBlockComments(
  LAYOUT.slice(LAYOUT.indexOf('<script'), LAYOUT.indexOf('</script>')),
)

describe('MainLayout: el salto solo de los ping pongs (lectura del .vue)', () => {
  const FROM = LAYOUT_SCRIPT.indexOf('resolveCaminoAutoStepRoute({')
  const WATCH_START = LAYOUT_SCRIPT.lastIndexOf('watch(', FROM)
  const WATCH = LAYOUT_SCRIPT.slice(WATCH_START, LAYOUT_SCRIPT.indexOf('\n)\n', FROM) + 3)

  it('la decisión pasa por la función pura, en un solo lugar', () => {
    expect(FROM).toBeGreaterThanOrEqual(0)
    expect(LAYOUT_SCRIPT.match(/resolveCaminoAutoStepRoute\(/g) ?? []).toHaveLength(1)
    expect(WATCH).toContain('() => avisosStore.prompt')
  })

  it('espera la sesión y el consentimiento en clear antes de decidir', () => {
    expect(WATCH).toContain('authStore.isAuthenticated')
    expect(WATCH).toMatch(/consentStore\.gate !== 'clear'/)
  })

  it('una sola vez por apertura: lleva caminoAutoStepHandled, lo pasa a la decisión y lo baja al desloguear', () => {
    expect(WATCH).toContain('alreadyHandled: caminoAutoStepHandled')
    expect(WATCH).toContain('waitedMs:')
    expect(LAYOUT_SCRIPT).toContain('() => avisosStore.loading')
    expect(WATCH).toContain('caminoAutoStepHandled = true')
    expect(LAYOUT_SCRIPT).toContain('let caminoAutoStepHandled = false')
    expect(LAYOUT_SCRIPT.match(/caminoAutoStepHandled = false/g) ?? []).toHaveLength(2)
    // Se declara antes del primer watch con `immediate`, que lo baja al desloguear (si no, falla por TDZ).
    expect(LAYOUT_SCRIPT.indexOf('let caminoAutoStepHandled')).toBeLessThan(
      LAYOUT_SCRIPT.indexOf('avisosStore.reset()'),
    )
  })

  it('el router.push del salto tiene .catch (F10) y no es un await que cuelgue la entrada', () => {
    expect(WATCH).toContain('router.push(target)')
    expect(WATCH).toContain('.catch(')
    expect(WATCH).not.toContain('await')
  })

  it('no toca el prompt, no mide layout y no escribe estado', () => {
    expect(WATCH).not.toContain('clearPrompt')
    expect(WATCH).not.toContain('avisosStore.prompt =')
    expect(WATCH).not.toMatch(
      /ResizeObserver|getBoundingClientRect|offsetHeight|offsetWidth|scrollHeight/,
    )
    expect(WATCH).not.toMatch(/\.value\s*=[^=]/)
  })

  it('no usa console y atrapa con unknown', () => {
    expect(LAYOUT_SCRIPT).not.toMatch(/console\./)
    expect(WATCH).toContain('(err: unknown)')
  })
})

// El ping pong no trae `aviso`: los dos diálogos que leen `prompt.aviso.id` al descartar o tocar no pueden
// tratarlo como un aviso (el chequeo de tipos lo marcó al sumar el kind).
describe('los diálogos de avisos no leen el aviso de un camino_step', () => {
  it.each(['ImprovementPromptDialog.vue', 'RatingPromptDialog.vue'])(
    '%s excluye camino_step antes de leer p.aviso.id',
    (file) => {
      const source = readFileSync(
        fileURLToPath(new URL(`../../src/components/${file}`, import.meta.url)),
        'utf8',
      )
      expect(source).toContain(
        "p && p.kind !== 'share_piece' && p.kind !== 'camino_step' ? p.aviso.id : null",
      )
    },
  )
})
