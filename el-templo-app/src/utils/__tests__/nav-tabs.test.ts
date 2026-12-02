import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  AGORA_PATH,
  AGORA_ROUTE_NAME,
  buildNavTabs,
  GUIA_PATH,
  isNavTabActive,
  NAV_TABS,
  navTabDot,
  navTabIcon,
  ORACULO_HOME_PATH,
  ORACULO_HOME_ROUTE_NAME,
  oraculoNotices,
  pathIsUnder,
  PLANES_PATH,
  type NavTabKey,
  type NavTabsInput,
  type OraculoNotices,
  type OraculoNoticesInput,
} from '../nav-tabs'
import { NEW_MEMBER_DAYS } from 'src/modules/guia/new-member'
import { AGORA_TAB_LABEL, ORACULO_DOT_LABELS, ORACULO_TAB_LABEL } from 'src/constants/oraculo-copy'

// Fase 220 (NAV-02, NAV-03, D-02, D-11 a D-16, DP-3, DP-7, DP-19). La barra no se puede montar en un test
// (DP-5), así que la lógica vive en funciones puras y se prueba acá. Este test NO fija nombres de ícono
// (DP-7): cambiar el par de íconos es tocar `nav-tabs.ts` y nada más.

const NOW = new Date('2026-11-30T12:00:00Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000).toISOString()

const baseNoticesInput: OraculoNoticesInput = {
  role: 'member',
  introStoriesSeenAt: null,
  memberSince: daysAgo(10),
  hasUnseenPlanUpdate: false,
  now: NOW,
}

const NONE: OraculoNotices = { plan: false, intro: false }
const PLAN_ONLY: OraculoNotices = { plan: true, intro: false }
const INTRO_ONLY: OraculoNotices = { plan: false, intro: true }
const BOTH: OraculoNotices = { plan: true, intro: true }

const baseInput: NavTabsInput = {
  notices: NONE,
  path: '/mi-templo',
  evaluationEligible: false,
  agoraUnseen: 0,
}
const withInput = (patch: Partial<NavTabsInput>): NavTabsInput => ({ ...baseInput, ...patch })

describe('lista de botones', () => {
  it('el orden es Mi Templo, Ágora, Entrenar, Reservas, Oráculo (D-02)', () => {
    expect(NAV_TABS.map((t) => t.key)).toEqual([
      'mi-templo',
      'agora',
      'entrenar',
      'reservas',
      'oraculo',
    ])
  })

  it('las etiquetas salen de oraculo-copy para las dos nuevas', () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual([
      'Mi Templo',
      AGORA_TAB_LABEL,
      'Entrenar',
      'Reservas',
      ORACULO_TAB_LABEL,
    ])
  })

  it('cada botón lleva a su dirección y las cinco son distintas', () => {
    const tos = NAV_TABS.map((t) => t.to)
    expect(tos).toEqual(['/mi-templo', AGORA_PATH, '/training', '/reservas', ORACULO_HOME_PATH])
    expect(new Set(tos).size).toBe(5)
  })

  it('las direcciones de DP-2 no cambiaron', () => {
    expect(ORACULO_HOME_PATH).toBe('/training/guia/inicio')
    expect(ORACULO_HOME_ROUTE_NAME).toBe('guia-inicio')
    expect(GUIA_PATH).toBe('/training/guia')
    expect(PLANES_PATH).toBe('/planes')
    expect(AGORA_PATH).toBe('/agora')
    expect(AGORA_ROUTE_NAME).toBe('agora')
  })

  it('cada botón tiene ícono y los cinco son distintos', () => {
    const icons = NAV_TABS.map((t) => t.icon)
    for (const icon of icons) expect(icon.length).toBeGreaterThan(0)
    expect(new Set(icons).size).toBe(5)
  })

  it.each(NAV_TABS.map((t) => [t.key, t.icon] as const))(
    'navTabIcon(%s) devuelve el de la lista',
    (key, icon) => {
      expect(navTabIcon(key)).toBe(icon)
    },
  )

  it('navTabIcon con una key que no está en la lista lanza con la key en el mensaje', () => {
    expect(() => navTabIcon('no-existe' as NavTabKey)).toThrow('no-existe')
  })

  it('solo Entrenar (26px) y Ágora (28px) llevan tamaño propio', () => {
    for (const tab of NAV_TABS) {
      if (tab.key === 'entrenar') expect(tab.size).toBe('26px')
      else if (tab.key === 'agora') expect(tab.size).toBe('28px')
      else expect(tab.size).toBeUndefined()
    }
  })
})

describe('pathIsUnder', () => {
  it.each([
    ['/planes', '/planes', true],
    ['/planes/x', '/planes', true],
    ['/planesXYZ', '/planes', false],
    ['/', '/planes', false],
    ['/training/guia/inicio', '/training/guia', true],
    ['/training/guiaX', '/training/guia', false],
  ])('pathIsUnder(%s, %s) = %s', (path, base, expected) => {
    expect(pathIsUnder(path, base)).toBe(expected)
  })
})

describe('botón activo', () => {
  const cases: ReadonlyArray<readonly [string, NavTabKey | null]> = [
    ['/mi-templo', 'mi-templo'],
    ['/agora', 'agora'],
    ['/agora/olimpo', 'agora'],
    ['/encuentros/5', 'agora'],
    ['/encuentros', 'agora'],
    ['/encuentrosXYZ', null],
    ['/training', 'entrenar'],
    ['/training/session/2026-01-01', 'entrenar'],
    ['/training/conquer/evolucion', 'entrenar'],
    ['/training/guia', 'oraculo'],
    ['/training/guia/inicio', 'oraculo'],
    ['/training/guia/cuerpo', 'oraculo'],
    ['/training/guia/cuerpo/pecho', 'oraculo'],
    ['/planes', 'oraculo'],
    ['/planes/x', 'oraculo'],
    ['/reservas', 'reservas'],
    ['/encuentros/12', 'agora'],
    ['/profile', null],
    ['/notificaciones', null],
    ['/planesXYZ', null],
    ['/mi-templo-x', null],
  ]

  it.each(cases)('%s marca %s', (path, expected) => {
    const active = NAV_TABS.filter((t) => isNavTabActive(t, path)).map((t) => t.key)
    expect(active).toEqual(expected === null ? [] : [expected])
  })

  it.each([
    '/training/guia',
    '/training/guia/inicio',
    '/training/guia/cuerpo',
    '/training/guia/cuerpo/pecho',
  ])('Entrenar no se marca dentro de %s', (path) => {
    const entrenar = NAV_TABS.find((t) => t.key === 'entrenar')
    expect(entrenar).toBeDefined()
    if (entrenar) expect(isNavTabActive(entrenar, path)).toBe(false)
  })
})

describe('oraculoNotices', () => {
  it('plan sigue a hasUnseenPlanUpdate', () => {
    expect(oraculoNotices({ ...baseNoticesInput, hasUnseenPlanUpdate: true }).plan).toBe(true)
    expect(oraculoNotices({ ...baseNoticesInput, hasUnseenPlanUpdate: false }).plan).toBe(false)
    expect(oraculoNotices({ ...baseNoticesInput, hasUnseenPlanUpdate: undefined }).plan).toBe(false)
  })

  it('el aviso de plan no depende del rol (DP-26)', () => {
    expect(
      oraculoNotices({ ...baseNoticesInput, role: 'coach', hasUnseenPlanUpdate: true }).plan,
    ).toBe(true)
  })

  it('intro: alumno nuevo que no abrió las historias → true', () => {
    expect(oraculoNotices(baseNoticesInput).intro).toBe(true)
  })

  it(`intro: alumno con ${NEW_MEMBER_DAYS + 1} días de alta → false (D-14)`, () => {
    expect(
      oraculoNotices({ ...baseNoticesInput, memberSince: daysAgo(NEW_MEMBER_DAYS + 1) }).intro,
    ).toBe(false)
  })

  it('intro: historias vistas → false', () => {
    expect(oraculoNotices({ ...baseNoticesInput, introStoriesSeenAt: daysAgo(1) }).intro).toBe(
      false,
    )
  })

  it('intro: sin rol o con rol de staff → false', () => {
    expect(oraculoNotices({ ...baseNoticesInput, role: null }).intro).toBe(false)
    expect(oraculoNotices({ ...baseNoticesInput, role: 'coach' }).intro).toBe(false)
  })

  it('los dos avisos son independientes', () => {
    expect(oraculoNotices({ ...baseNoticesInput, hasUnseenPlanUpdate: true })).toEqual(BOTH)
    expect(oraculoNotices({ ...baseNoticesInput, introStoriesSeenAt: daysAgo(1) })).toEqual(NONE)
  })
})

describe('navTabDot', () => {
  it('oráculo con solo plan cargado → texto de plan', () => {
    expect(navTabDot('oraculo', withInput({ notices: PLAN_ONLY }))).toEqual({
      label: ORACULO_DOT_LABELS.plan,
    })
  })

  it('oráculo con solo Empezá acá → texto de intro', () => {
    expect(navTabDot('oraculo', withInput({ notices: INTRO_ONLY }))).toEqual({
      label: ORACULO_DOT_LABELS.intro,
    })
  })

  it('oráculo con los dos avisos → un solo punto con el texto de los dos (D-11)', () => {
    expect(navTabDot('oraculo', withInput({ notices: BOTH }))).toEqual({
      label: ORACULO_DOT_LABELS.both,
    })
  })

  it('oráculo sin avisos → sin punto', () => {
    expect(navTabDot('oraculo', withInput({ notices: NONE }))).toBeNull()
  })

  it.each(['/planes', '/planes/x'])(
    'oráculo con solo plan cargado dentro de %s → sin punto (D-13)',
    (path) => {
      expect(navTabDot('oraculo', withInput({ notices: PLAN_ONLY, path }))).toBeNull()
    },
  )

  it('oráculo con los dos avisos dentro de /planes → queda el de Empezá acá', () => {
    expect(navTabDot('oraculo', withInput({ notices: BOTH, path: '/planes' }))).toEqual({
      label: ORACULO_DOT_LABELS.intro,
    })
  })

  it('oráculo con plan cargado en una dirección parecida a /planes (/planesXYZ) → sigue el punto', () => {
    expect(navTabDot('oraculo', withInput({ notices: PLAN_ONLY, path: '/planesXYZ' }))).toEqual({
      label: ORACULO_DOT_LABELS.plan,
    })
  })

  it('oráculo con solo Empezá acá dentro de las historias → sigue el punto (D-13)', () => {
    expect(
      navTabDot('oraculo', withInput({ notices: INTRO_ONLY, path: '/training/guia' })),
    ).toEqual({
      label: ORACULO_DOT_LABELS.intro,
    })
  })

  it('mi-templo con evaluación pendiente → punto decorativo, sin texto', () => {
    const dot = navTabDot('mi-templo', withInput({ evaluationEligible: true }))
    expect(dot).toEqual({})
    expect(dot).not.toHaveProperty('label')
  })

  it('mi-templo sin evaluación pendiente → sin punto, aunque Oráculo tenga avisos', () => {
    expect(
      navTabDot('mi-templo', withInput({ evaluationEligible: false, notices: BOTH })),
    ).toBeNull()
  })

  it('mi-templo no cambia con los avisos de Oráculo', () => {
    expect(navTabDot('mi-templo', withInput({ evaluationEligible: true, notices: BOTH }))).toEqual(
      {},
    )
  })

  it.each(['entrenar', 'reservas'] as const)('%s nunca lleva punto', (key) => {
    expect(navTabDot(key, withInput({ notices: BOTH, evaluationEligible: true }))).toBeNull()
    expect(navTabDot(key, withInput({ agoraUnseen: 5 }))).toBeNull()
  })

  describe('Ágora (221 D-24)', () => {
    it('sin encuentros nuevos no lleva punto', () => {
      expect(navTabDot('agora', withInput({ agoraUnseen: 0 }))).toBeNull()
    })

    it('con uno: punto con el texto del singular', () => {
      expect(navTabDot('agora', withInput({ agoraUnseen: 1, path: '/mi-templo' }))).toEqual({
        label: 'Novedad: encuentro nuevo',
      })
    })

    it('con varios: punto con el texto del plural', () => {
      expect(navTabDot('agora', withInput({ agoraUnseen: 3 }))).toEqual({
        label: 'Novedades: 3 encuentros nuevos',
      })
    })

    it.each(['/agora', '/agora/algo'])('estando en %s no se dibuja', (path) => {
      expect(navTabDot('agora', withInput({ agoraUnseen: 2, path }))).toBeNull()
    })

    it('en la página de un encuentro sí se dibuja (DP-23)', () => {
      expect(navTabDot('agora', withInput({ agoraUnseen: 2, path: '/encuentros/5' }))).toEqual({
        label: 'Novedades: 2 encuentros nuevos',
      })
    })

    it('el Olimpo no prende el punto: la entrada no trae ningún dato suyo', () => {
      expect(Object.keys(baseInput).sort()).toEqual(
        ['agoraUnseen', 'evaluationEligible', 'notices', 'path'].sort(),
      )
    })

    it('no cambia los puntos de Oráculo ni de Mi Templo', () => {
      const base = withInput({ notices: BOTH, evaluationEligible: true })
      const con = withInput({ notices: BOTH, evaluationEligible: true, agoraUnseen: 4 })
      expect(navTabDot('oraculo', con)).toEqual(navTabDot('oraculo', base))
      expect(navTabDot('mi-templo', con)).toEqual(navTabDot('mi-templo', base))
    })
  })
})

describe('buildNavTabs', () => {
  it('devuelve los cinco botones en el orden de la lista, con active y dot de las otras funciones', () => {
    const input = withInput({ notices: BOTH, path: '/training/guia', evaluationEligible: true })
    const tabs = buildNavTabs(input)
    expect(tabs.map((t) => t.key)).toEqual(NAV_TABS.map((t) => t.key))
    for (const tab of tabs) {
      expect(tab.active).toBe(isNavTabActive(tab, input.path))
      expect(tab.dot).toEqual(navTabDot(tab.key, input))
    }
  })

  it('conserva los datos de cada botón de la lista', () => {
    const tabs = buildNavTabs(baseInput)
    NAV_TABS.forEach((tab, i) => {
      expect(tabs[i]?.to).toBe(tab.to)
      expect(tabs[i]?.label).toBe(tab.label)
      expect(tabs[i]?.icon).toBe(tab.icon)
    })
  })

  it('dentro de /planes con plan sin ver: Oráculo activo y sin punto', () => {
    const tabs = buildNavTabs(withInput({ notices: PLAN_ONLY, path: '/planes' }))
    const oraculo = tabs.find((t) => t.key === 'oraculo')
    expect(oraculo?.active).toBe(true)
    expect(oraculo?.dot).toBeNull()
  })

  it('a lo sumo un botón activo en cada dirección de la tabla', () => {
    for (const path of [
      '/mi-templo',
      '/agora',
      '/training',
      '/training/guia/inicio',
      '/planes',
      '/reservas',
      '/profile',
    ]) {
      const active = buildNavTabs(withInput({ path })).filter((t) => t.active)
      expect(active.length).toBeLessThanOrEqual(1)
    }
  })
})

describe('D-15: el vencimiento del plan no entra al punto', () => {
  const SOURCE = readFileSync(fileURLToPath(new URL('../nav-tabs.ts', import.meta.url)), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s\/\/.*$/gm, '')

  it.each(['endDate', 'daysRemaining', 'hasActivePlan', 'expir', 'venc'])(
    'nav-tabs.ts no menciona %s',
    (word) => {
      expect(SOURCE).not.toContain(word)
    },
  )

  it('nav-tabs.ts no depende de Vue, del router, de stores ni del interruptor de anatomía (DP-6)', () => {
    expect(SOURCE).not.toMatch(/from 'vue|from 'pinia|vue-router|stores\/|featureFlags/)
  })
})
